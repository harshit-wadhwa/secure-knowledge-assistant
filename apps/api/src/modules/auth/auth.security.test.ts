import '../../config/loadDotenv.js';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { loadConfig, resetConfigCache } from '../../config/env.js';
import { closePool, getPool } from '../../db/pool.js';
import { createApiKey } from './keys.service.js';

const runIntegration = !!process.env.SKA_RUN_DB_INTEGRATION;

describe.runIf(runIntegration)('auth security integration', () => {
  let hrKey = '';
  let financeKey = '';
  let hrSectionId = '';
  let hrDocumentId = '';
  let restrictedSectionId = '';

  beforeAll(async () => {
    resetConfigCache();
    const config = loadConfig(process.env);
    const pool = getPool(config);
    const hr = await createApiKey(pool, config, { teamSlug: 'hr', label: 'test-hr' });
    const fin = await createApiKey(pool, config, { teamSlug: 'finance', label: 'test-fin' });
    hrKey = hr.rawKey;
    financeKey = fin.rawKey;

    const hrDoc = await pool.query<{ id: string }>(
      `SELECT d.id FROM documents d JOIN teams t ON t.id = d.owner_team_id
       WHERE t.slug = 'hr' AND d.title ILIKE '%salary%' AND d.status = 'active' LIMIT 1`,
    );
    hrDocumentId = hrDoc.rows[0]?.id ?? '';
    if (hrDocumentId) {
      const sec = await pool.query<{ id: string }>(
        `SELECT id FROM sections WHERE document_id = $1 LIMIT 1`,
        [hrDocumentId],
      );
      hrSectionId = sec.rows[0]?.id ?? '';
    }
    restrictedSectionId = hrSectionId;
  }, 60_000);

  afterAll(async () => {
    await closePool();
  });

  const app = () => createApp(loadConfig(process.env));

  it('rejects missing credentials uniformly', async () => {
    const res = await request(app()).get('/me');
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid or missing credentials.');
  });

  it('rejects body with team field on search', async () => {
    const res = await request(app())
      .post('/search')
      .set('X-API-Key', hrKey)
      .send({ query: 'leave', team: 'finance' });
    expect(res.status).toBe(400);
  });

  it('rejects body with team field on ask', async () => {
    const res = await request(app())
      .post('/ask')
      .set('X-API-Key', hrKey)
      .send({ question: 'How many sick days?', team: 'finance' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('team');
  });

  it('returns identical not_found for restricted section', async () => {
    if (!restrictedSectionId || !hrDocumentId) return;
    const restricted = await request(app())
      .get(`/sections/${restrictedSectionId}`)
      .query({ document_id: hrDocumentId })
      .set('X-API-Key', financeKey);
    const missing = await request(app())
      .get(`/sections/00000000-0000-4000-8000-000000000099`)
      .query({ document_id: '00000000-0000-4000-8000-000000000001' })
      .set('X-API-Key', financeKey);
    expect(restricted.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(restricted.body.error.message).toBe(missing.body.error.message);
  });

  it('stores only key hashes in the database', async () => {
    const config = loadConfig(process.env);
    const pool = getPool(config);
    const secretPart = hrKey.split('_').slice(2).join('_');
    const hashLeak = await pool.query(
      `SELECT COUNT(*)::int AS n FROM api_keys WHERE encode(key_hash, 'hex') ILIKE $1 OR key_prefix = $2`,
      [`%${secretPart.slice(0, 8)}%`, secretPart],
    );
    expect(hashLeak.rows[0]?.n).toBe(0);
    const auditLeak = await pool.query(
      `SELECT COUNT(*)::int AS n FROM audit_logs WHERE query ILIKE $1`,
      [`%${hrKey.slice(0, 12)}%`],
    );
    expect(auditLeak.rows[0]?.n).toBe(0);
  });
});