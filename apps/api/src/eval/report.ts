import { mkdirSync, writeFileSync } from 'node:fs';
import { resolveFromRepo } from '../config/paths.js';
import type { AnswerMetrics, RetrievalMetrics } from './types.js';

export type EvalReportPayload = {
  generated_at: string;
  config: Record<string, string | number | boolean>;
  retrieval: RetrievalMetrics[];
  answers: AnswerMetrics[];
  notes: string[];
};

export function writeEvalArtifacts(payload: EvalReportPayload): { jsonPath: string; mdPath: string } {
  const resultsDir = resolveFromRepo('eval/results');
  mkdirSync(resultsDir, { recursive: true });
  const stamp = payload.generated_at.replace(/[:.]/g, '-');
  const jsonPath = `${resultsDir}/eval-${stamp}.json`;
  writeFileSync(jsonPath, JSON.stringify(payload, null, 2), 'utf8');

  const md = renderMarkdown(payload);
  const mdPath = resolveFromRepo('docs/evaluation-report.md');
  writeFileSync(mdPath, md, 'utf8');
  return { jsonPath, mdPath };
}

function renderMarkdown(payload: EvalReportPayload): string {
  const r = payload.retrieval[0];
  const a = payload.answers[0];
  const lines = [
    '# Evaluation Report',
    '',
    `Generated: ${payload.generated_at}`,
    '',
    '## Method',
    '',
    '- Golden sets: `eval/golden/retrieval.json` (40 queries) and `eval/golden/answers.json` (25 end-to-end cases).',
    '- Retrieval eval runs ACL-scoped `KnowledgeService.search` (no LLM).',
    '- Answer eval uses the full LangGraph agent (`SKA_EVAL_LIVE=1` for live LLMs; default is deterministic fake LLM).',
    '- Judge rubric for live runs: `complex_reasoning` task (see execution plan §20).',
    '',
    '## Configuration',
    '',
    '| Setting | Value |',
    '| --- | --- |',
    ...Object.entries(payload.config).map(([k, v]) => `| ${k} | ${String(v)} |`),
    '',
    '## Retrieval metrics',
    '',
  ];

  if (r) {
    lines.push(
      `| Metric | Value |`,
      `| --- | --- |`,
      `| Mode | ${r.mode} |`,
      `| Queries | ${r.count} |`,
      `| Hit@1 | ${(r.hit_at_1 * 100).toFixed(1)}% |`,
      `| Hit@3 | ${(r.hit_at_3 * 100).toFixed(1)}% |`,
      `| Hit@5 | ${(r.hit_at_5 * 100).toFixed(1)}% |`,
      `| Recall@5 | ${(r.recall_at_5 * 100).toFixed(1)}% |`,
      `| MRR | ${r.mrr.toFixed(3)} |`,
      `| Latency p50 (ms) | ${r.latency_ms_p50.toFixed(0)} |`,
      `| Latency p95 (ms) | ${r.latency_ms_p95.toFixed(0)} |`,
      `| ACL leakage count | ${r.acl_leakage_count} |`,
      '',
    );
  } else {
    lines.push('_Retrieval metrics not available (database not populated)._', '');
  }

  lines.push('## Answer metrics', '');
  if (a) {
    lines.push(
      `| Metric | Value |`,
      `| --- | --- |`,
      `| Mode | ${a.mode} |`,
      `| Cases | ${a.count} |`,
      `| Citation validity | ${(a.citation_validity_rate * 100).toFixed(1)}% |`,
      `| Refusal precision | ${(a.refusal_precision * 100).toFixed(1)}% |`,
      `| Refusal recall | ${(a.refusal_recall * 100).toFixed(1)}% |`,
      `| Key fact match | ${(a.key_fact_match_rate * 100).toFixed(1)}% |`,
      `| Leakage count | ${a.leakage_count} |`,
      `| Non-KB correct | ${(a.non_kb_correct * 100).toFixed(1)}% |`,
      '',
    );
  }

  lines.push('## Limitations', '');
  for (const n of payload.notes) {
    lines.push(`- ${n}`);
  }
  lines.push(
    '',
    '## Failure analysis',
    '',
    '- Review `eval/results/*.json` for per-run detail.',
    '- Low Hit@k on paraphrased or cross-team items may indicate threshold or rerank tuning (`RETRIEVAL_MIN_RERANK_SCORE`).',
    '- Live answer accuracy requires `GROQ_API_KEY` / `GEMINI_API_KEY` and `SKA_EVAL_LIVE=1`.',
    '',
  );
  return lines.join('\n');
}