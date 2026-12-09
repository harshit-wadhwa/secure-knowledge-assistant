import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type pg from 'pg';
import type { AppConfig } from '../../config/env.js';

export type ApiKeyRecord = {
  id: string;
  teamId: string;
  teamSlug: string;
  label: string;
  keyPrefix: string;
  status: string;
  expiresAt: Date | null;
};

const KEY_PREFIX = 'ska_';

export function hashApiKeySecret(secret: string, pepper: string): Buffer {
  return createHmac('sha256', pepper).update(secret).digest();
}

export function generateApiKeyMaterial(): { rawKey: string; prefix: string; secret: string } {
  const prefix = randomBytes(4).toString('hex');
  const secret = randomBytes(32).toString('base64url');
  const rawKey = `${KEY_PREFIX}${prefix}_${secret}`;
  return { rawKey, prefix, secret };
}

export function parseRawApiKey(raw: string): { prefix: string; secret: string } | null {
  if (!raw.startsWith(KEY_PREFIX)) return null;
  const rest = raw.slice(KEY_PREFIX.length);
  const underscore = rest.indexOf('_');
  if (underscore <= 0) return null;
  const prefix = rest.slice(0, underscore);
  const secret = rest.slice(underscore + 1);
  if (prefix.length < 6 || secret.length < 16) return null;
  return { prefix, secret };
}

export async function createApiKey(
  pool: pg.Pool,
  config: AppConfig,
  input: { teamSlug: string; label: string; expiresInDays?: number },
): Promise<{ rawKey: string; keyPrefix: string; teamSlug: string }> {
  const { rows: teams } = await pool.query<{ id: string; slug: string }>(
    `SELECT id, slug FROM teams WHERE slug = $1`,
    [input.teamSlug],
  );
  const team = teams[0];
  if (!team) throw new Error(`Unknown team: ${input.teamSlug}`);

  const { rawKey, prefix, secret } = generateApiKeyMaterial();
  const hash = hashApiKeySecret(secret, config.API_KEY_PEPPER);
  const expiresAt =
    input.expiresInDays && input.expiresInDays > 0
      ? new Date(Date.now() + input.expiresInDays * 86_400_000)
      : null;

  await pool.query(
    `INSERT INTO api_keys (team_id, label, key_prefix, key_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [team.id, input.label, prefix, hash, expiresAt],
  );

  return { rawKey, keyPrefix: prefix, teamSlug: team.slug };
}

export async function verifyApiKey(
  pool: pg.Pool,
  config: AppConfig,
  rawKey: string,
): Promise<ApiKeyRecord | null> {
  const parsed = parseRawApiKey(rawKey.trim());
  if (!parsed) return null;

  const { rows } = await pool.query<{
    id: string;
    team_id: string;
    team_slug: string;
    label: string;
    key_prefix: string;
    key_hash: Buffer;
    status: string;
    expires_at: Date | null;
  }>(
    `SELECT k.id, k.team_id, t.slug AS team_slug, k.label, k.key_prefix, k.key_hash, k.status, k.expires_at
     FROM api_keys k
     JOIN teams t ON t.id = k.team_id
     WHERE k.key_prefix = $1`,
    [parsed.prefix],
  );
  const row = rows[0];
  if (!row || row.status !== 'active') return null;
  if (row.expires_at && row.expires_at.getTime() < Date.now()) return null;

  const expected = hashApiKeySecret(parsed.secret, config.API_KEY_PEPPER);
  if (row.key_hash.length !== expected.length) return null;
  if (!timingSafeEqual(row.key_hash, expected)) return null;

  await pool.query(`UPDATE api_keys SET last_used_at = now() WHERE id = $1`, [row.id]);

  return {
    id: row.id,
    teamId: row.team_id,
    teamSlug: row.team_slug,
    label: row.label,
    keyPrefix: row.key_prefix,
    status: row.status,
    expiresAt: row.expires_at,
  };
}

export async function revokeApiKey(pool: pg.Pool, keyPrefix: string): Promise<boolean> {
  const result = await pool.query(
    `UPDATE api_keys SET status = 'revoked', revoked_at = now()
     WHERE key_prefix = $1 AND status = 'active'`,
    [keyPrefix],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listApiKeyPrefixes(pool: pg.Pool): Promise<
  Array<{ keyPrefix: string; teamSlug: string; label: string; status: string }>
> {
  const { rows } = await pool.query<{
    key_prefix: string;
    team_slug: string;
    label: string;
    status: string;
  }>(
    `SELECT k.key_prefix, t.slug AS team_slug, k.label, k.status
     FROM api_keys k
     JOIN teams t ON t.id = k.team_id
     ORDER BY t.slug, k.created_at`,
  );
  return rows.map((r) => ({
    keyPrefix: r.key_prefix,
    teamSlug: r.team_slug,
    label: r.label,
    status: r.status,
  }));
}