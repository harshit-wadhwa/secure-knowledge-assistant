import '../config/loadDotenv.js';
import { loadConfig } from '../config/env.js';
import { closePool, getPool } from '../db/pool.js';
import { runIngestion } from '../modules/ingestion/pipeline.js';

function parseArgs(argv: string[]): { reembed: boolean } {
  return { reembed: argv.includes('--reembed') };
}

async function main(): Promise<void> {
  const config = loadConfig();
  const pool = getPool(config);
  const opts = parseArgs(process.argv.slice(2));
  const report = await runIngestion(pool, config, opts);

  console.log(
    JSON.stringify(
      {
        ok: true,
        ...report,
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