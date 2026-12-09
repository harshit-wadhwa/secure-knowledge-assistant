import type { AppConfig } from '../../config/env.js';
import type { RerankCandidate, RerankScore, Reranker } from './types.js';

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

type CrossEncoder = (pair: string | string[]) => Promise<{ logits?: Float32Array | number[]; score?: number }>;

let modelPromise: Promise<CrossEncoder> | undefined;

async function getModel(modelName: string): Promise<CrossEncoder> {
  if (!modelPromise) {
    modelPromise = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      if (process.env.HF_HOME) env.cacheDir = process.env.HF_HOME;
      return (await pipeline('text-classification', modelName, { dtype: 'fp32' })) as unknown as CrossEncoder;
    })();
  }
  return modelPromise;
}

export class LocalReranker implements Reranker {
  readonly id: string;
  private readonly model: string;

  constructor(config: AppConfig) {
    this.model = config.RERANK_MODEL;
    this.id = `local:${this.model}`;
  }

  async rerank(query: string, candidates: RerankCandidate[]): Promise<RerankScore[]> {
    if (candidates.length === 0) return [];
    const model = await getModel(this.model);
    const scores: RerankScore[] = [];
    for (const c of candidates) {
      const out = await model(`${query} [SEP] ${c.text.slice(0, 512)}`);
      const logit =
        typeof out.score === 'number'
          ? out.score
          : Array.isArray(out.logits)
            ? (out.logits[0] ?? 0)
            : 0;
      scores.push({ id: c.id, score: sigmoid(Number(logit)) });
    }
    scores.sort((a, b) => b.score - a.score);
    return scores;
  }
}