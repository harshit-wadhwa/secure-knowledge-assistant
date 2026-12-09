import type pg from 'pg';
import pgvector from 'pgvector/pg';
import type { AuthContext } from '../auth/authContext.js';
import { assertSqlHasAcl } from './acl.sql.js';
import type { SearchHit, SectionDetail, SourceSummary } from './types.js';

type SearchRow = {
  chunk_id: string;
  content: string;
  chunk_ordinal: number;
  section_id: string;
  section_heading: string;
  section_path: string;
  page_start: number | null;
  page_end: number | null;
  document_id: string;
  document_title: string;
  doc_type: string;
  version: string;
  effective_date: string;
  visibility: 'company' | 'team';
  owner_team_id: string | null;
  team_slug: string | null;
  vector_score: string;
};

export class ScopedKnowledgeRepo {
  constructor(
    private readonly client: pg.PoolClient,
    private readonly ctx: AuthContext,
  ) {}

  async vectorSearch(params: {
    queryEmbedding: number[];
    embeddingModel: string;
    limit: number;
    useSeqScan?: boolean;
  }): Promise<SearchHit[]> {
    if (params.useSeqScan === true) {
      await this.client.query(`SET LOCAL enable_indexscan = off`);
      await this.client.query(`SET LOCAL enable_bitmapscan = off`);
    }
    await this.client.query(`SET LOCAL hnsw.iterative_scan = relaxed_order`);
    await this.client.query(`SET LOCAL hnsw.ef_search = 100`);

    const sql = `
      SELECT
        c.id AS chunk_id,
        c.content,
        c.ordinal AS chunk_ordinal,
        s.id AS section_id,
        s.heading AS section_heading,
        s.section_path,
        s.page_start,
        s.page_end,
        d.id AS document_id,
        d.title AS document_title,
        d.doc_type,
        d.version,
        d.effective_date::text AS effective_date,
        d.visibility,
        d.owner_team_id,
        t.slug AS team_slug,
        (1 - (c.embedding <=> $1::vector))::text AS vector_score
      FROM chunks c
      JOIN sections s ON s.id = c.section_id
      JOIN documents d ON d.id = c.document_id
      LEFT JOIN teams t ON t.id = d.owner_team_id
      WHERE d.status = 'active'
        AND c.embedding_model = $2
        AND (d.visibility = 'company' OR d.owner_team_id = $3::uuid)
      ORDER BY c.embedding <=> $1::vector
      LIMIT $4
    `;
    assertSqlHasAcl(sql);

    const vec = pgvector.toSql(params.queryEmbedding);
    const { rows } = await this.client.query<SearchRow>(sql, [
      vec,
      params.embeddingModel,
      this.ctx.teamId,
      params.limit,
    ]);

    return rows.map((r) => ({
      chunkId: r.chunk_id,
      content: r.content,
      chunkOrdinal: r.chunk_ordinal,
      sectionId: r.section_id,
      sectionHeading: r.section_heading,
      sectionPath: r.section_path,
      pageStart: r.page_start,
      pageEnd: r.page_end,
      documentId: r.document_id,
      documentTitle: r.document_title,
      docType: r.doc_type,
      version: r.version,
      effectiveDate: r.effective_date,
      visibility: r.visibility,
      ownerTeamId: r.owner_team_id,
      teamSlug: r.team_slug,
      vectorScore: Number(r.vector_score),
      rerankScore: Number(r.vector_score),
      score: Number(r.vector_score),
    }));
  }

  async getSection(documentId: string, sectionId: string): Promise<SectionDetail | null> {
    const sql = `
      SELECT
        d.id AS document_id,
        d.title AS document_title,
        s.id AS section_id,
        s.heading AS section_heading,
        s.section_path,
        d.version,
        d.effective_date::text AS effective_date,
        t.slug AS team_slug,
        s.page_start,
        s.page_end,
        s.content AS text
      FROM sections s
      JOIN documents d ON d.id = s.document_id
      LEFT JOIN teams t ON t.id = d.owner_team_id
      WHERE s.id = $1::uuid
        AND d.id = $2::uuid
        AND (d.visibility = 'company' OR d.owner_team_id = $3::uuid)
    `;
    assertSqlHasAcl(sql);
    const { rows } = await this.client.query(sql, [sectionId, documentId, this.ctx.teamId]);
    const r = rows[0] as
      | {
          document_id: string;
          document_title: string;
          section_id: string;
          section_heading: string;
          section_path: string;
          version: string;
          effective_date: string;
          team_slug: string | null;
          page_start: number | null;
          page_end: number | null;
          text: string;
        }
      | undefined;
    if (!r) return null;
    return {
      documentId: r.document_id,
      documentTitle: r.document_title,
      sectionId: r.section_id,
      sectionHeading: r.section_heading,
      sectionPath: r.section_path,
      version: r.version,
      effectiveDate: r.effective_date,
      teamSlug: r.team_slug,
      pageStart: r.page_start,
      pageEnd: r.page_end,
      text: r.text,
    };
  }

  async listSources(params: {
    query?: string;
    docType?: string;
    includeSections: boolean;
  }): Promise<SourceSummary[]> {
    const sql = `
      SELECT
        d.id AS document_id,
        d.title,
        d.doc_type,
        d.visibility,
        t.slug AS team_slug,
        d.version,
        d.effective_date::text AS effective_date
      FROM documents d
      LEFT JOIN teams t ON t.id = d.owner_team_id
      WHERE d.status = 'active'
        AND (d.visibility = 'company' OR d.owner_team_id = $1::uuid)
        AND ($2::text IS NULL OR d.title ILIKE '%' || $2 || '%')
        AND ($3::text IS NULL OR d.doc_type = $3)
      ORDER BY d.title
    `;
    assertSqlHasAcl(sql);
    const filter = params.query?.trim() || null;
    const docType = params.docType ?? null;
    const { rows } = await this.client.query(sql, [this.ctx.teamId, filter, docType]);

    const summaries: SourceSummary[] = [];
    for (const row of rows as Array<{
      document_id: string;
      title: string;
      doc_type: string;
      visibility: 'company' | 'team';
      team_slug: string | null;
      version: string;
      effective_date: string;
    }>) {
      const item: SourceSummary = {
        documentId: row.document_id,
        title: row.title,
        docType: row.doc_type,
        visibility: row.visibility,
        teamSlug: row.team_slug,
        version: row.version,
        effectiveDate: row.effective_date,
      };
      if (params.includeSections) {
        const secSql = `
          SELECT s.id AS section_id, s.heading, s.section_path
          FROM sections s
          WHERE s.document_id = $1::uuid
          ORDER BY s.ordinal
        `;
        const sec = await this.client.query(secSql, [row.document_id]);
        item.sections = sec.rows.map((s) => ({
          sectionId: (s as { section_id: string }).section_id,
          heading: (s as { heading: string }).heading,
          sectionPath: (s as { section_path: string }).section_path,
        }));
      }
      summaries.push(item);
    }
    return summaries;
  }
}