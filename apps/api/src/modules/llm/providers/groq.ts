import Groq from 'groq-sdk';
import type { AppConfig } from '../../../config/env.js';
import { LlmError } from '../errors.js';
import type { LlmProvider, LlmRequest, Usage } from '../types.js';

function mapGroqError(err: unknown, provider: string): LlmError {
  const status = (err as { status?: number })?.status;
  const message = err instanceof Error ? err.message : String(err);
  if (status === 401 || status === 403) {
    return new LlmError(message, 'auth', false, false, provider);
  }
  if (status === 429) return new LlmError(message, 'rate_limit', false, true, provider);
  if (status === 400) return new LlmError(message, 'bad_request', false, false, provider);
  if (status && status >= 500) return new LlmError(message, 'unavailable', true, true, provider);
  if (message.toLowerCase().includes('timeout')) {
    return new LlmError(message, 'timeout', true, true, provider);
  }
  return new LlmError(message, 'unavailable', true, true, provider);
}

export class GroqLlmProvider implements LlmProvider {
  readonly name = 'groq';
  private readonly client: Groq | null;

  constructor(config: AppConfig) {
    this.client = config.GROQ_API_KEY ? new Groq({ apiKey: config.GROQ_API_KEY }) : null;
  }

  async generate(
    req: LlmRequest,
    model: string,
    signal?: AbortSignal,
  ): Promise<{ text: string; usage: Usage }> {
    if (!this.client) throw new LlmError('Groq API key missing', 'auth', false, true, this.name);

    try {
      const response = await this.client.chat.completions.create(
        {
          model,
          messages: [
            ...(req.system ? [{ role: 'system' as const, content: req.system }] : []),
            ...req.messages.map((m) => ({ role: m.role, content: m.content })),
          ],
          temperature: req.temperature ?? 0.2,
          max_tokens: req.maxOutputTokens ?? 800,
          response_format: req.responseSchema ? { type: 'json_object' } : undefined,
        },
        { signal },
      );
      const text = response.choices[0]?.message?.content ?? '';
      if (!text) throw new LlmError('Empty Groq response', 'invalid_output', true, false, this.name);
      return {
        text,
        usage: {
          inputTokens: response.usage?.prompt_tokens ?? 0,
          outputTokens: response.usage?.completion_tokens ?? 0,
        },
      };
    } catch (err) {
      if (err instanceof LlmError) throw err;
      throw mapGroqError(err, this.name);
    }
  }
}