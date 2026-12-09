import type { RerankCandidate, RerankScore, Reranker } from './types.js';

function lexicalScore(query: string, text: string): number {
  const q = new Set(query.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
  const words = text.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  if (q.size === 0 || words.length === 0) return 0;
  let hits = 0;
  for (const w of words) {
    if (q.has(w)) hits++;
  }
  return Math.min(1, hits / Math.max(3, q.size));
}

/** Placeholder until Phase 5A wires the Model Router for LLM reranking. */
export class LlmRerankerStub implements Reranker {
  readonly id = 'llm:stub-lexical';

  async rerank(query: string, candidates: RerankCandidate[]): Promise<RerankScore[]> {
    const scored = candidates.map((c) => ({
      id: c.id,
      score: lexicalScore(query, c.text),
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored;
  }
}