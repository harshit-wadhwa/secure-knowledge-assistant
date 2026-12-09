import type { AppConfig } from '../../config/env.js';
import { activeEmbeddingModelId } from '../../config/env.js';
import { assertDim, l2Normalize } from './math.js';
import type { EmbeddingProvider } from './types.js';

const QUERY_PREFIX = 'Represent this sentence for searching relevant passages: ';

type Pipeline = {
  (text: string, options: { pooling: 'mean'; normalize: boolean }): Promise<{ data: Float32Array }>;
};

let pipelinePromise: Promise<Pipeline> | undefined;

async function getPipeline(model: string): Promise<Pipeline> {
  if (!pipelinePromise) {
    pipelinePromise = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      if (process.env.HF_HOME) {
        env.cacheDir = process.env.HF_HOME;
      }
      return (await pipeline('feature-extraction', model, {
        dtype: 'fp32',
      })) as Pipeline;
    })();
  }
  return pipelinePromise;
}

export class LocalEmbeddingProvider implements EmbeddingProvider {
  readonly id: string;
  readonly dim: number;
  private readonly model: string;

  constructor(config: AppConfig) {
    this.model = config.EMBEDDING_MODEL;
    this.dim = config.EMBEDDING_DIM;
    this.id = activeEmbeddingModelId(config);
  }

  private async embedOne(text: string): Promise<number[]> {
    const pipe = await getPipeline(this.model);
    const out = await pipe(text, { pooling: 'mean', normalize: true });
    const vec = Array.from(out.data);
    assertDim(vec, this.dim);
    return l2Normalize(vec);
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    const batchSize = 8;
    const out: number[][] = [];
    for (let i = 0; i < texts.length; i += batchSize) {
      const slice = texts.slice(i, i + batchSize);
      const batch = await Promise.all(slice.map((t) => this.embedOne(t)));
      out.push(...batch);
    }
    return out;
  }

  async embedQuery(text: string): Promise<number[]> {
    return this.embedOne(`${QUERY_PREFIX}${text}`);
  }
}