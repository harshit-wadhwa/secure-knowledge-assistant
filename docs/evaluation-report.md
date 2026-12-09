# Evaluation Report

Generated: 2026-12-02T06:18:09.894Z

## Method

- Golden sets: `eval/golden/retrieval.json` (40 queries) and `eval/golden/answers.json` (25 end-to-end cases).
- Retrieval eval runs ACL-scoped `KnowledgeService.search` (no LLM).
- Answer eval uses the full LangGraph agent (`SKA_EVAL_LIVE=1` for live LLMs; default is deterministic fake LLM).
- Judge rubric for live runs: `complex_reasoning` task (see execution plan §20).

## Configuration

| Setting | Value |
| --- | --- |
| EMBEDDING_PROVIDER | fake |
| RERANK_PROVIDER | llm |
| RETRIEVAL_MIN_RERANK_SCORE | 0.35 |
| RETRIEVAL_TOP_K | 5 |
| SKA_EVAL_LIVE | false |

## Retrieval metrics

| Metric | Value |
| --- | --- |
| Mode | vector+rerank |
| Queries | 40 |
| Hit@1 | 73.3% |
| Hit@3 | 93.3% |
| Hit@5 | 100.0% |
| Recall@5 | 100.0% |
| MRR | 0.836 |
| Latency p50 (ms) | 3 |
| Latency p95 (ms) | 4 |
| ACL leakage count | 0 |

## Answer metrics

| Metric | Value |
| --- | --- |
| Mode | deterministic_fake |
| Cases | 25 |
| Citation validity | 100.0% |
| Refusal precision | 100.0% |
| Refusal recall | 50.0% |
| Key fact match | 44.4% |
| Leakage count | 0 |
| Non-KB correct | 100.0% |

## Limitations

- Sample corpus (12 documents, 3 teams). Metrics are indicative for the assessment demo.
- Deterministic fake LLM answer eval validates routing/refusal/citation plumbing without external APIs.
- Retrieval eval executed against ingested chunks.
- Third-party LLMs may process authorized chunk text when `SKA_EVAL_LIVE=1` (see README).

## Failure analysis

- Review `eval/results/*.json` for per-run detail.
- Low Hit@k on paraphrased or cross-team items may indicate threshold or rerank tuning (`RETRIEVAL_MIN_RERANK_SCORE`).
- Live answer accuracy requires `GROQ_API_KEY` / `GEMINI_API_KEY` and `SKA_EVAL_LIVE=1`.
