export type RerankCandidate = { id: string; text: string };
export type RerankScore = { id: string; score: number };

export interface Reranker {
  readonly id: string;
  rerank(query: string, candidates: RerankCandidate[]): Promise<RerankScore[]>;
}