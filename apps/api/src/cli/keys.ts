import '../config/loadDotenv.js';
import { loadConfig, resetConfigCache } from '../config/env.js';
import { closePool, getPool } from '../db/pool.js';
import { createApiKey, listApiKeyPrefixes, revokeApiKey } from '../modules/auth/keys.service.js';

function usage(): void {
  console.log(`Usage:
  npm run keys -- create --team <slug> --label <label> [--expires-in-days N]
  npm run keys -- revoke --prefix <key_prefix>
  npm run keys -- list`);
}

function parseArgs(argv: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === 'create' || a === 'revoke' || a === 'list') {
      out.command = a;
      continue;
    }
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        out[key] = true;
      } else {
        out[key] = next;
        i++;
      }
    }
  }
  return out;
}

async function main(): Promise<void> {
  resetConfigCache();
  const config = loadConfig();
  const pool = getPool(config);
  const args = parseArgs(process.argv.slice(2));
  const command = args.command as string | undefined;

  if (command === 'list') {
    const rows = await listApiKeyPrefixes(pool);
    console.log(JSON.stringify(rows, null, 2));
    return;
  }

  if (command === 'create') {
    const team = args.team as string | undefined;
    const label = args.label as string | undefined;
    if (!team || !label) {
      usage();
      process.exit(1);
    }
    const expires = args['expires-in-days']
      ? Number(args['expires-in-days'])
      : undefined;
    const created = await createApiKey(pool, config, {
      teamSlug: team,
      label,
      expiresInDays: expires,
    });
    console.log(
      JSON.stringify(
        {
          team: created.teamSlug,
          key_prefix: created.keyPrefix,
          api_key: created.rawKey,
          warning: 'Store the api_key now; it will not be shown again.',
        },
        null,
        2,
      ),
    );
    return;
  }

  if (command === 'revoke') {
    const prefix = args.prefix as string | undefined;
    if (!prefix) {
      usage();
      process.exit(1);
    }
    const ok = await revokeApiKey(pool, prefix);
    console.log(JSON.stringify({ revoked: ok, prefix }, null, 2));
    return;
  }

  usage();
  process.exit(1);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });