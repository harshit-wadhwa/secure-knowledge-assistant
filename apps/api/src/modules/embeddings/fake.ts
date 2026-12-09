import { createHash } from 'node:crypto';
import { assertDim, l2Normalize } from './math.js';
import type { EmbeddingProvider } from './types.js';

function bagOfWordsVector(text: string, dim: number): number[] {
  const out = new Array<number>(dim).fill(0);
  const words = text.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  for (const word of words) {
    const h = createHash('sha256').update(word).digest();
    const idx = h[0]! % dim;
    out[idx] = (out[idx] ?? 0) + 1;
  }
  return l2Normalize(out);
}

export class FakeEmbeddingProvider implements EmbeddingProvider {
  readonly id = 'fake:hash-v1';
  readonly dim: number;

  constructor(dim = 768) {
    this.dim = dim;
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    return texts.map((t) => {
      const v = bagOfWordsVector(t, this.dim);
      assertDim(v, this.dim);
      return v;
    });
  }

  async embedQuery(text: string): Promise<number[]> {
    const v = bagOfWordsVector(text, this.dim);
    assertDim(v, this.dim);
    return v;
  }
}