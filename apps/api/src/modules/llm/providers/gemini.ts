import { GoogleGenAI } from '@google/genai';
import type { AppConfig } from '../../../config/env.js';
import { LlmError } from '../errors.js';
import type { LlmProvider, LlmRequest, Usage } from '../types.js';

function mapGeminiError(err: unknown, provider: string): LlmError {
  const message = err instanceof Error ? err.message : String(err);
  const lower = message.toLowerCase();
  if (lower.includes('429') || lower.includes('quota')) {
    return new LlmError(message, 'rate_limit', false, true, provider);
  }
  if (lower.includes('401') || lower.includes('403') || lower.includes('api key')) {
    return new LlmError(message, 'auth', false, false, provider);
  }
  if (lower.includes('timeout')) return new LlmError(message, 'timeout', true, true, provider);
  if (lower.includes('400')) return new LlmError(message, 'bad_request', false, false, provider);
  return new LlmError(message, 'unavailable', true, true, provider);
}

export class GeminiLlmProvider implements LlmProvider {
  readonly name = 'gemini';
  private readonly client: GoogleGenAI | null;

  constructor(config: AppConfig) {
    this.client = config.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: config.GEMINI_API_KEY }) : null;
  }

  async generate(
    req: LlmRequest,
    model: string,
    signal?: AbortSignal,
  ): Promise<{ text: string; usage: Usage }> {
    if (!this.client) throw new LlmError('Gemini API key missing', 'auth', false, true, this.name);
    try {
      const response = await this.client.models.generateContent(
        {
          model,
          contents: req.messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
          config: {
            systemInstruction: req.system,
            temperature: req.temperature ?? 0.2,
            maxOutputTokens: req.maxOutputTokens ?? 800,
            responseMimeType: req.responseSchema ? 'application/json' : undefined,
            abortSignal: signal,
          },
        },
      );
      const text = response.text ?? '';
      if (!text) throw new LlmError('Empty Gemini response', 'invalid_output', true, false, this.name);
      return {
        text,
        usage: {
          inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
        },
      };
    } catch (err) {
      if (err instanceof LlmError) throw err;
      throw mapGeminiError(err, this.name);
    }
  }
}