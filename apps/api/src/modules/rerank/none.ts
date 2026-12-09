import type { RerankCandidate, RerankScore, Reranker } from './types.js';

export class NoneReranker implements Reranker {
  readonly id = 'none';
  async rerank(_query: string, candidates: RerankCandidate[]): Promise<RerankScore[]> {
    const n = candidates.length || 1;
    return candidates.map((c, i) => ({ id: c.id, score: 1 - i / n }));
  }
}