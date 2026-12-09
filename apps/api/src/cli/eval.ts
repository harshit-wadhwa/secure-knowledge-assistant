import '../config/loadDotenv.js';
import { loadConfig, resetConfigCache } from '../config/env.js';
import { closePool, getPool } from '../db/pool.js';
import { runAnswerEval } from '../eval/runAnswers.js';
import { runRetrievalEval } from '../eval/runRetrieval.js';
import { writeEvalArtifacts } from '../eval/report.js';

async function main(): Promise<void> {
  resetConfigCache();
  const config = loadConfig();
  const pool = getPool(config);

  let retrievalOk = false;
  const retrieval: Awaited<ReturnType<typeof runRetrievalEval>>[] = [];
  try {
    const { rows } = await pool.query<{ n: string }>(`SELECT COUNT(*)::text AS n FROM chunks`);
    if (Number(rows[0]?.n ?? '0') > 0) {
      retrieval.push(await runRetrievalEval(pool, config, 'vector+rerank'));
      retrievalOk = true;
    }
  } catch (err) {
    console.error('Retrieval eval skipped:', err instanceof Error ? err.message : err);
  }

  const live = process.env.SKA_EVAL_LIVE === '1';
  const answers = [await runAnswerEval(pool, config, live ? 'live' : 'deterministic_fake')];

  const payload = {
    generated_at: new Date().toISOString(),
    config: {
      EMBEDDING_PROVIDER: config.EMBEDDING_PROVIDER,
      RERANK_PROVIDER: config.RERANK_PROVIDER,
      RETRIEVAL_MIN_RERANK_SCORE: config.RETRIEVAL_MIN_RERANK_SCORE,
      RETRIEVAL_TOP_K: config.RETRIEVAL_TOP_K,
      SKA_EVAL_LIVE: live,
    },
    retrieval,
    answers,
    notes: [
      'Sample corpus (12 documents, 3 teams). Metrics are indicative for the assessment demo.',
      'Deterministic fake LLM answer eval validates routing/refusal/citation plumbing without external APIs.',
      retrievalOk
        ? 'Retrieval eval executed against ingested chunks.'
        : 'Retrieval eval skipped: ingest corpus first (`npm run ingest`).',
      'Third-party LLMs may process authorized chunk text when `SKA_EVAL_LIVE=1` (see README).',
    ],
  };

  const { jsonPath, mdPath } = writeEvalArtifacts(payload);
  console.log(JSON.stringify({ ok: true, jsonPath, mdPath, retrieval_ran: retrievalOk }, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });