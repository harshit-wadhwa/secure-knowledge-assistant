import type { AppConfig } from '../../config/env.js';
import { LocalReranker } from './local.js';
import { LlmRerankerStub } from './llm.js';
import { NoneReranker } from './none.js';
import type { Reranker } from './types.js';

export function createReranker(config: AppConfig): Reranker {
  if (config.NODE_ENV === 'test') {
    return new LlmRerankerStub();
  }
  switch (config.RERANK_PROVIDER) {
    case 'none':
      return new NoneReranker();
    case 'llm':
      return new LlmRerankerStub();
    case 'local':
    default:
      return new LocalReranker(config);
  }
}