import type { z } from 'zod';

export type LlmTask =
  | 'classification'
  | 'query_rewrite'
  | 'answer_generation'
  | 'complex_reasoning';

export type LlmErrorKind =
  | 'rate_limit'
  | 'timeout'
  | 'unavailable'
  | 'auth'
  | 'bad_request'
  | 'content_filter'
  | 'invalid_output';

export type Usage = { inputTokens: number; outputTokens: number };

export type LlmAttempt = {
  provider: string;
  model: string;
  ok: boolean;
  errorKind?: LlmErrorKind;
};

export type LlmRequest = {
  task: LlmTask;
  system?: string;
  messages: { role: 'user' | 'assistant'; content: string }[];
  responseSchema?: z.ZodTypeAny;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs: number;
  requestId: string;
};

export type LlmResponse = {
  text: string;
  parsed?: unknown;
  provider: string;
  model: string;
  usage: Usage;
  latencyMs: number;
  attempts: LlmAttempt[];
  fallbackUsed: boolean;
};

export type ModelCandidate = { provider: string; model: string };

export interface LlmProvider {
  readonly name: string;
  generate(req: LlmRequest, model: string, signal?: AbortSignal): Promise<{ text: string; usage: Usage }>;
}