import type { AppConfig } from '../../config/env.js';
import { activeEmbeddingModelId } from '../../config/env.js';
import { assertDim, l2Normalize } from './math.js';
import type { EmbeddingProvider } from './types.js';

async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly id: string;
  readonly dim: number;
  private readonly apiKey: string;
  private readonly model: string;

  constructor(config: AppConfig) {
    if (!config.GEMINI_API_KEY) {
      throw new Error('GEMINI_API_KEY is required when EMBEDDING_PROVIDER=gemini');
    }
    this.apiKey = config.GEMINI_API_KEY;
    this.model = config.EMBEDDING_MODEL;
    this.dim = config.EMBEDDING_DIM;
    this.id = activeEmbeddingModelId(config);
  }

  private async call(
    text: string,
    taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY',
    attempt = 0,
  ): Promise<number[]> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:embedContent?key=${encodeURIComponent(this.apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: { parts: [{ text }] },
        taskType,
        outputDimensionality: this.dim,
      }),
    });
    if (res.status === 429 && attempt < 4) {
      await sleep(500 * (attempt + 1));
      return this.call(text, taskType, attempt + 1);
    }
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Gemini embedding failed: ${res.status} ${body.slice(0, 200)}`);
    }
    const json = (await res.json()) as { embedding?: { values?: number[] } };
    const values = json.embedding?.values;
    if (!values) throw new Error('Gemini embedding response missing values');
    assertDim(values, this.dim);
    return l2Normalize(values);
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    const out: number[][] = [];
    for (const text of texts) {
      out.push(await this.call(text, 'RETRIEVAL_DOCUMENT'));
    }
    return out;
  }

  async embedQuery(text: string): Promise<number[]> {
    return this.call(text, 'RETRIEVAL_QUERY');
  }
}