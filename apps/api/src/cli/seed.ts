import '../config/loadDotenv.js';
import { randomBytes } from 'node:crypto';
import { loadConfig, resetConfigCache } from '../config/env.js';
import { resolveFromRepo } from '../config/paths.js';
import { closePool, getPool } from '../db/pool.js';
import { createApiKey } from '../modules/auth/keys.service.js';
import { loadAndValidateManifest } from '../modules/ingestion/manifest.js';
import { hashPassword } from '../modules/auth/password.js';

async function main(): Promise<void> {
  resetConfigCache();
  const config = loadConfig();
  const pool = getPool(config);
  const { manifest } = await loadAndValidateManifest(resolveFromRepo(config.CORPUS_DIR));

  for (const team of manifest.teams) {
    await pool.query(
      `INSERT INTO teams (slug, name) VALUES ($1, $2)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name`,
      [team.slug, team.name],
    );
  }

  const issuedKeys: Array<{ team: string; prefix: string; api_key?: string }> = [];
  for (const team of manifest.teams) {
    const { rows } = await pool.query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM api_keys k JOIN teams t ON t.id = k.team_id
       WHERE t.slug = $1 AND k.status = 'active'`,
      [team.slug],
    );
    if (Number(rows[0]?.n ?? '0') > 0) {
      issuedKeys.push({ team: team.slug, prefix: '(existing active key retained)' });
      continue;
    }
    const created = await createApiKey(pool, config, {
      teamSlug: team.slug,
      label: `${team.slug}-demo`,
    });
    issuedKeys.push({
      team: team.slug,
      prefix: created.keyPrefix,
      api_key: created.rawKey,
    });
  }

  const users: Array<{ email: string; team: string; password: string }> = [];
  for (const team of manifest.teams) {
    const email = `${team.slug}@demo.local`;
    const { rows } = await pool.query<{ id: string }>(
      `SELECT id FROM users WHERE email = $1`,
      [email],
    );
    if (rows[0]) continue;
    const password = randomBytes(9).toString('base64url');
    const { rows: teamRow } = await pool.query<{ id: string }>(
      `SELECT id FROM teams WHERE slug = $1`,
      [team.slug],
    );
    if (!teamRow[0]) continue;
    await pool.query(
      `INSERT INTO users (email, password_hash, team_id, role)
       VALUES ($1, $2, $3, 'member')`,
      [email, hashPassword(password), teamRow[0].id],
    );
    users.push({ email, team: team.slug, password });
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        api_keys: issuedKeys,
        demo_users: users,
        note: 'Save api_key and password values now; they are not stored in plaintext.',
      },
      null,
      2,
    ),
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });