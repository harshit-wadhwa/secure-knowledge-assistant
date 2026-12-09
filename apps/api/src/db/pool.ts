import pg, { type PoolClient } from 'pg';
import pgvector from 'pgvector/pg';
import type { AppConfig } from '../config/env.js';

let pool: pg.Pool | undefined;

export function getPool(config: AppConfig): pg.Pool {
  if (!pool) {
    pool = new pg.Pool({ connectionString: config.DATABASE_URL });
  }
  return pool;
}

/** Call once per checked-out client before vector-typed queries (avoids pg client query overlap). */
export async function registerPgVectorTypes(client: PoolClient): Promise<void> {
  await pgvector.registerTypes(client);
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}