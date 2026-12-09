import '../config/loadDotenv.js';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (!process.env.DATABASE_URL || typeof process.env.DATABASE_URL !== 'string') {
  console.error(
    'DATABASE_URL is not set. Copy .env.example to the repo root .env and set DATABASE_URL.',
  );
  process.exit(1);
}

const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const direction = process.argv[2] === 'down' ? 'down' : 'up';

try {
  execSync(
    `npx node-pg-migrate ${direction} --migrations-dir src/db/migrations --migration-file-language sql`,
    {
      cwd: apiRoot,
      stdio: 'inherit',
      env: process.env,
      shell: process.platform === 'win32' ? 'cmd.exe' : '/bin/sh',
    },
  );
} catch {
  process.exit(1);
}