import type { LlmErrorKind } from './types.js';

export class LlmError extends Error {
  constructor(
    message: string,
    public readonly kind: LlmErrorKind,
    public readonly retryable: boolean,
    public readonly fallbackEligible: boolean,
    public readonly provider: string,
  ) {
    super(message);
    this.name = 'LlmError';
  }
}

export class LlmUnavailableError extends Error {
  constructor(public readonly attempts: { provider: string; model: string; errorKind?: LlmErrorKind }[]) {
    super('All LLM providers failed');
    this.name = 'LlmUnavailableError';
  }
}