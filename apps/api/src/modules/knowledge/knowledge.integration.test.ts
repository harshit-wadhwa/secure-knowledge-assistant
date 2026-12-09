import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig, resetConfigCache } from '../../config/env.js';
import { closePool, getPool } from '../../db/pool.js';
import type { AuthContext } from '../auth/authContext.js';
import { runIngestion } from '../ingestion/pipeline.js';
import { KnowledgeService } from './knowledge.service.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../');

const runIntegration = !!process.env.SKA_RUN_DB_INTEGRATION;

describe.runIf(runIntegration)('KnowledgeService integration', () => {
  let hrTeamId = '';
  let financeTeamId = '';
  let service: KnowledgeService;

  beforeAll(async () => {
    resetConfigCache();
    process.env.EMBEDDING_PROVIDER = 'fake';
    process.env.RERANK_PROVIDER = 'llm';
    process.env.CORPUS_DIR = path.join(root, 'corpus');
    const config = loadConfig(process.env);
    const pool = getPool(config);
    await runIngestion(pool, config, { reembed: true });
    const teams = await pool.query<{ id: string; slug: string }>(
      `SELECT id, slug FROM teams WHERE slug IN ('hr','finance')`,
    );
    hrTeamId = teams.rows.find((r) => r.slug === 'hr')?.id ?? '';
    financeTeamId = teams.rows.find((r) => r.slug === 'finance')?.id ?? '';
    service = new KnowledgeService(pool, config);
  }, 120_000);

  afterAll(async () => {
    await closePool();
  });

  const ctx = (teamId: string, slug: string): AuthContext => ({
    requestId: 'test',
    principal: { type: 'test', id: 'test' },
    teamId,
    teamSlug: slug,
  });

  it('HR search can see HR leave policy details', async () => {
    const hits = await service.search(ctx(hrTeamId, 'hr'), 'How many paid sick leave days?');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((h) => h.documentTitle.toLowerCase().includes('leave'))).toBe(true);
  });

  it('Finance search does not return HR-only salary band chunks', async () => {
    const hits = await service.search(ctx(financeTeamId, 'finance'), 'salary bands engineering level');
    const leaked = hits.filter(
      (h) => h.visibility === 'team' && h.teamSlug === 'hr' && h.documentTitle.toLowerCase().includes('salary'),
    );
    expect(leaked).toHaveLength(0);
  });

  it('listSources differs by team', async () => {
    const hrSources = await service.listSources(ctx(hrTeamId, 'hr'));
    const finSources = await service.listSources(ctx(financeTeamId, 'finance'));
    expect(hrSources.some((s) => s.title.toLowerCase().includes('salary'))).toBe(true);
    expect(finSources.some((s) => s.title.toLowerCase().includes('salary'))).toBe(false);
  });
});