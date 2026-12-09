import type { AppConfig } from '../../config/env.js';
import type { LlmTask, ModelCandidate } from './types.js';

function parseChain(value: string | undefined): ModelCandidate[] {
  if (!value?.trim()) return [];
  return value.split(',').map((part) => {
    const [provider, ...modelParts] = part.trim().split(':');
    const model = modelParts.join(':');
    if (!provider || !model) {
      throw new Error(`Invalid model chain entry: ${part}`);
    }
    return { provider, model };
  });
}

function envTaskKey(task: LlmTask): string {
  return task.toUpperCase();
}

const DEFAULT_CHAINS: Record<LlmTask, { primary: ModelCandidate; fallbacks: ModelCandidate[] }> = {
  classification: {
    primary: { provider: 'groq', model: 'llama-3.1-8b-instant' },
    fallbacks: [{ provider: 'gemini', model: 'gemini-2.5-flash-lite' }],
  },
  query_rewrite: {
    primary: { provider: 'groq', model: 'llama-3.1-8b-instant' },
    fallbacks: [{ provider: 'gemini', model: 'gemini-2.5-flash-lite' }],
  },
  answer_generation: {
    primary: { provider: 'groq', model: 'llama-3.3-70b-versatile' },
    fallbacks: [{ provider: 'gemini', model: 'gemini-2.5-flash' }],
  },
  complex_reasoning: {
    primary: { provider: 'groq', model: 'llama-3.3-70b-versatile' },
    fallbacks: [{ provider: 'gemini', model: 'gemini-2.5-flash' }],
  },
};

export function resolveModelChain(
  task: LlmTask,
  config: AppConfig,
): ModelCandidate[] {
  const defaults = DEFAULT_CHAINS[task];
  const primaryRaw = process.env[`LLM_${envTaskKey(task)}_PRIMARY`];
  const fallbackRaw = process.env[`LLM_${envTaskKey(task)}_FALLBACKS`];

  const primary = primaryRaw ? parseChain(primaryRaw)[0]! : defaults.primary;
  const fallbacks = fallbackRaw
    ? parseChain(fallbackRaw)
    : config.LLM_FALLBACK_ENABLED
      ? defaults.fallbacks
      : [];

  const out = [primary, ...fallbacks];
  const seen = new Set<string>();
  return out.filter((c) => {
    const key = `${c.provider}:${c.model}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}