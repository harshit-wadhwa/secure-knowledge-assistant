import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type pg from 'pg';
import pgvector from 'pgvector/pg';
import type { AppConfig } from '../../config/env.js';
import { registerPgVectorTypes } from '../../db/pool.js';
import { activeEmbeddingModelId } from '../../config/env.js';
import { resolveFromRepo } from '../../config/paths.js';
import { createEmbeddingProvider } from '../embeddings/factory.js';
import { chunkSections } from './chunker.js';
import { loadAndValidateManifest, type ManifestDocument } from './manifest.js';
import { mimeTypeForFile, parseDocumentFile } from './parsers/index.js';
import { sectionize } from './sectioner.js';

export type IngestionReport = {
  documentsProcessed: number;
  documentsSkipped: number;
  sectionsCreated: number;
  chunksCreated: number;
  chunksPerTeam: Record<string, number>;
  warnings: string[];
};

async function sha256File(filePath: string): Promise<string> {
  const buf = await readFile(filePath);
  return createHash('sha256').update(buf).digest('hex');
}

async function upsertTeams(
  client: pg.PoolClient,
  teams: { slug: string; name: string }[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (const team of teams) {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO teams (slug, name)
       VALUES ($1, $2)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [team.slug, team.name],
    );
    map.set(team.slug, rows[0]!.id);
  }
  return map;
}

async function findExistingByHash(
  client: pg.PoolClient,
  docKey: string,
  version: string,
  fileSha: string,
): Promise<boolean> {
  const { rows } = await client.query<{ id: string }>(
    `SELECT id FROM documents
     WHERE doc_key = $1 AND version = $2 AND file_sha256 = $3 AND status = 'active'`,
    [docKey, version, fileSha],
  );
  return rows.length > 0;
}

async function ingestOneDocument(
  client: pg.PoolClient,
  config: AppConfig,
  corpusDir: string,
  doc: ManifestDocument,
  teamIds: Map<string, string>,
  _reembed: boolean,
): Promise<{ sections: number; chunks: number; teamSlug: string | null; warnings: string[] }> {
  const filePath = path.join(corpusDir, doc.file);
  const fileSha = await sha256File(filePath);

  const blocks = await parseDocumentFile(filePath);
  const { sections, warnings } = sectionize(blocks);
  const chunks = chunkSections(doc.title, sections);
  const embedder = createEmbeddingProvider(config);
  const embeddings = await embedder.embedDocuments(chunks.map((c) => c.embedText));
  const embeddingModel = activeEmbeddingModelId(config);

  const ownerTeamId = doc.team ? (teamIds.get(doc.team) ?? null) : null;
  if (doc.visibility === 'team' && !ownerTeamId) {
    throw new Error(`Missing team id for team document ${doc.doc_key}`);
  }

  await client.query(
    `UPDATE documents SET status = 'superseded'
     WHERE doc_key = $1 AND status = 'active' AND version <> $2`,
    [doc.doc_key, doc.version],
  );

  const pageCount =
    sections.reduce((max, s) => Math.max(max, s.pageEnd ?? 0), 0) ||
    sections.length > 0
      ? 1
      : null;

  const { rows: docRows } = await client.query<{ id: string }>(
    `INSERT INTO documents (
      doc_key, title, doc_type, visibility, owner_team_id, version, effective_date,
      status, source_file, mime_type, file_sha256, page_count
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,'active',$8,$9,$10,$11)
    ON CONFLICT (doc_key, version) DO UPDATE SET
      title = EXCLUDED.title,
      doc_type = EXCLUDED.doc_type,
      visibility = EXCLUDED.visibility,
      owner_team_id = EXCLUDED.owner_team_id,
      effective_date = EXCLUDED.effective_date,
      status = 'active',
      source_file = EXCLUDED.source_file,
      mime_type = EXCLUDED.mime_type,
      file_sha256 = EXCLUDED.file_sha256,
      page_count = EXCLUDED.page_count,
      ingested_at = now()
    RETURNING id`,
    [
      doc.doc_key,
      doc.title,
      doc.doc_type,
      doc.visibility,
      ownerTeamId,
      doc.version,
      doc.effective_date,
      doc.file,
      mimeTypeForFile(filePath),
      fileSha,
      pageCount,
    ],
  );
  const documentId = docRows[0]!.id;

  await client.query(`DELETE FROM sections WHERE document_id = $1`, [documentId]);

  const sectionIdByOrdinal = new Map<number, string>();
  for (const section of sections) {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO sections (
        document_id, ordinal, level, heading, section_path, page_start, page_end, content
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING id`,
      [
        documentId,
        section.ordinal,
        section.level,
        section.heading,
        section.sectionPath,
        section.pageStart,
        section.pageEnd,
        section.content,
      ],
    );
    sectionIdByOrdinal.set(section.ordinal, rows[0]!.id);
  }

  let chunkCount = 0;
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    const sectionId = sectionIdByOrdinal.get(chunk.sectionOrdinal);
    if (!sectionId) continue;
    const embedding = pgvector.toSql(embeddings[i]!);
    await client.query(
      `INSERT INTO chunks (
        document_id, section_id, ordinal, content, token_estimate, embedding, embedding_model
      ) VALUES ($1,$2,$3,$4,$5,$6::vector,$7)`,
      [
        documentId,
        sectionId,
        chunk.ordinal,
        chunk.content,
        chunk.tokenEstimate,
        embedding,
        embeddingModel,
      ],
    );
    chunkCount++;
  }

  return {
    sections: sections.length,
    chunks: chunkCount,
    teamSlug: doc.team ?? 'company',
    warnings,
  };
}

export async function runIngestion(
  pool: pg.Pool,
  config: AppConfig,
  options: { reembed?: boolean } = {},
): Promise<IngestionReport> {
  const corpusDir = resolveFromRepo(config.CORPUS_DIR);
  const { manifest, warnings: manifestWarnings } = await loadAndValidateManifest(corpusDir);

  const report: IngestionReport = {
    documentsProcessed: 0,
    documentsSkipped: 0,
    sectionsCreated: 0,
    chunksCreated: 0,
    chunksPerTeam: {},
    warnings: [...manifestWarnings],
  };

  const client = await pool.connect();
  try {
    await registerPgVectorTypes(client);
    await client.query('BEGIN');
    const teamIds = await upsertTeams(client, manifest.teams);

    for (const doc of manifest.documents) {
      const filePath = path.join(corpusDir, doc.file);
      const fileSha = await sha256File(filePath);
      const skip =
        !options.reembed &&
        (await findExistingByHash(client, doc.doc_key, doc.version, fileSha));
      if (skip) {
        report.documentsSkipped++;
        continue;
      }

      const result = await ingestOneDocument(
        client,
        config,
        corpusDir,
        doc,
        teamIds,
        options.reembed === true,
      );
      if (result.sections === 0 && result.chunks === 0) {
        report.documentsSkipped++;
        continue;
      }
      report.documentsProcessed++;
      report.sectionsCreated += result.sections;
      report.chunksCreated += result.chunks;
      const key = result.teamSlug ?? 'company';
      report.chunksPerTeam[key] = (report.chunksPerTeam[key] ?? 0) + result.chunks;
      report.warnings.push(...result.warnings);
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return report;
}