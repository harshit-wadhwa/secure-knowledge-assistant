import type { AppConfig } from '../../config/env.js';
import { FakeEmbeddingProvider } from './fake.js';
import { GeminiEmbeddingProvider } from './gemini.js';
import { LocalEmbeddingProvider } from './local.js';
import type { EmbeddingProvider } from './types.js';

export function createEmbeddingProvider(config: AppConfig): EmbeddingProvider {
  if (config.NODE_ENV === 'test' || config.EMBEDDING_PROVIDER === 'fake') {
    return new FakeEmbeddingProvider(config.EMBEDDING_DIM);
  }
  switch (config.EMBEDDING_PROVIDER) {
    case 'gemini':
      return new GeminiEmbeddingProvider(config);
    case 'local':
    default:
      return new LocalEmbeddingProvider(config);
  }
}