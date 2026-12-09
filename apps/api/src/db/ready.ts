import type pg from 'pg';
import { activeEmbeddingModelId, type AppConfig } from '../config/env.js';

export type ReadyChecks = {
  database: boolean;
  migrations: boolean;
  embeddingModelGuard: boolean;
};

export async function runReadyChecks(client: pg.PoolClient, config: AppConfig): Promise<ReadyChecks> {
  const checks: ReadyChecks = {
    database: false,
    migrations: false,
    embeddingModelGuard: true,
  };

  try {
    await client.query('SELECT 1');
    checks.database = true;
  } catch {
    return checks;
  }

  try {
    const ext = await client.query<{ extname: string }>(
      `SELECT extname FROM pg_extension WHERE extname = 'vector'`,
    );
    const teams = await client.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'teams'
       ) AS exists`,
    );
    const migrations = await client.query<{ exists: boolean }>(
      `SELECT EXISTS (
         SELECT 1 FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = 'pgmigrations'
       ) AS exists`,
    );
    checks.migrations =
      ext.rowCount === 1 && teams.rows[0]?.exists === true && migrations.rows[0]?.exists === true;
  } catch {
    checks.migrations = false;
  }

  const expectedModel = activeEmbeddingModelId(config);
  try {
    const mixed = await client.query<{ cnt: string }>(
      `SELECT COUNT(DISTINCT embedding_model)::text AS cnt
       FROM chunks
       WHERE embedding_model IS NOT NULL AND embedding_model <> $1`,
      [expectedModel],
    );
    const count = Number(mixed.rows[0]?.cnt ?? '0');
  checks.embeddingModelGuard = !Number.isNaN(count) && count === 0;
  } catch {
    checks.embeddingModelGuard = false;
  }

  return checks;
}