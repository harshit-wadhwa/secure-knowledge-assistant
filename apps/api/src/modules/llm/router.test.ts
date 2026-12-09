import { beforeEach, describe, expect, it } from 'vitest';
import { loadConfig, resetConfigCache } from '../../config/env.js';
import { LlmError } from './errors.js';
import { LlmUnavailableError } from './errors.js';
import { FakeLlmProvider } from './providers/fake.js';
import { ModelRouter, resetModelRouter } from './router.js';
import type { LlmRequest } from './types.js';
import { z } from 'zod';

const baseEnv = {
  DATABASE_URL: 'postgres://ska:ska@localhost:5432/ska',
  API_KEY_PEPPER: 'a'.repeat(32),
  JWT_SECRET: 'b'.repeat(32),
  LLM_FALLBACK_ENABLED: 'true',
} as NodeJS.ProcessEnv;

function baseReq(overrides: Partial<LlmRequest> = {}): LlmRequest {
  return {
    task: 'classification',
    messages: [{ role: 'user', content: 'hi' }],
    responseSchema: z.object({ ok: z.boolean() }),
    timeoutMs: 2000,
    requestId: 'test_req',
    ...overrides,
  };
}

describe('ModelRouter', () => {
  beforeEach(() => {
    resetConfigCache();
    resetModelRouter();
    process.env.LLM_CLASSIFICATION_PRIMARY = 'groq:llama-test';
    process.env.LLM_CLASSIFICATION_FALLBACKS = 'gemini:gemini-test';
  });

  it('falls back to the second provider when the first fails', async () => {
    resetConfigCache();
    const config = loadConfig({ ...baseEnv, ...process.env });
    const groq = new FakeLlmProvider('groq', () => {
      throw new LlmError('down', 'unavailable', true, true, 'groq');
    });
    const gemini = new FakeLlmProvider('gemini', () => JSON.stringify({ ok: true }));
    const router = new ModelRouter(config, [groq, gemini]);
    const res = await router.invoke(baseReq());
    expect(res.fallbackUsed).toBe(true);
    expect(res.provider).toBe('gemini');
    expect(groq.callCount).toBeGreaterThanOrEqual(1);
    expect(gemini.callCount).toBe(1);
  });

  it('throws when all providers fail', async () => {
    resetConfigCache();
    const config = loadConfig({ ...baseEnv, ...process.env });
    const groq = new FakeLlmProvider('groq', () => {
      throw new LlmError('down', 'unavailable', true, true, 'groq');
    });
    const gemini = new FakeLlmProvider('gemini', () => {
      throw new LlmError('down', 'unavailable', true, true, 'gemini');
    });
    const router = new ModelRouter(config, [groq, gemini]);
    await expect(router.invoke(baseReq())).rejects.toBeInstanceOf(LlmUnavailableError);
  });
});