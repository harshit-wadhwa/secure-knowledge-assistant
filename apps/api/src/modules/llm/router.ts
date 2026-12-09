import type { AppConfig } from '../../config/env.js';
import { loadConfig } from '../../config/env.js';
import { CircuitBreaker } from './circuitBreaker.js';
import { LlmError, LlmUnavailableError } from './errors.js';
import { resolveModelChain } from './models.js';
import { GeminiLlmProvider } from './providers/gemini.js';
import { GroqLlmProvider } from './providers/groq.js';
import type { LlmProvider, LlmRequest, LlmResponse } from './types.js';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function parseJson(text: string): unknown {
  const trimmed = text.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1) return trimmed;
  return JSON.parse(trimmed.slice(start, end + 1));
}

export class ModelRouter {
  private readonly providers: Map<string, LlmProvider>;
  private readonly breakers: Map<string, CircuitBreaker>;

  constructor(
    private readonly config: AppConfig,
    providers?: LlmProvider[],
  ) {
    const all = providers ?? [new GroqLlmProvider(config), new GeminiLlmProvider(config)];
    this.providers = new Map(all.map((p) => [p.name, p]));
    this.breakers = new Map(
      [...this.providers.keys()].map((name) => [
        name,
        new CircuitBreaker(config.LLM_CB_FAILURE_THRESHOLD, config.LLM_CB_COOLDOWN_MS),
      ]),
    );
  }

  async invoke(req: LlmRequest): Promise<LlmResponse> {
    const chain = resolveModelChain(req.task, this.config);
    const attempts: LlmResponse['attempts'] = [];
    const maxRetries = req.task
      ? Number(process.env[`LLM_${req.task.toUpperCase()}_MAX_RETRIES`] ?? this.config.LLM_DEFAULT_MAX_RETRIES)
      : this.config.LLM_DEFAULT_MAX_RETRIES;

    for (let i = 0; i < chain.length; i++) {
      const candidate = chain[i]!;
      const provider = this.providers.get(candidate.provider);
      const breaker = this.breakers.get(candidate.provider);
      if (!provider) continue;
      if (breaker?.isOpen() && i < chain.length - 1) continue;

      let retries = 0;
      while (retries <= maxRetries) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), req.timeoutMs);
        const started = Date.now();
        try {
          const { text, usage } = await provider.generate(req, candidate.model, controller.signal);
          let parsed: unknown;
          if (req.responseSchema) {
            parsed = parseJson(text);
            const safe = req.responseSchema.safeParse(parsed);
            if (!safe.success) {
              if (retries < maxRetries) {
                retries++;
                continue;
              }
              throw new LlmError('Schema validation failed', 'invalid_output', true, true, provider.name);
            }
            parsed = safe.data;
          }
          breaker?.recordSuccess();
          return {
            text,
            parsed,
            provider: provider.name,
            model: candidate.model,
            usage,
            latencyMs: Date.now() - started,
            attempts: [...attempts, { provider: provider.name, model: candidate.model, ok: true }],
            fallbackUsed: i > 0,
          };
        } catch (err) {
          const llmErr =
            err instanceof LlmError
              ? err
              : new LlmError(err instanceof Error ? err.message : String(err), 'unavailable', true, true, provider.name);
          attempts.push({
            provider: provider.name,
            model: candidate.model,
            ok: false,
            errorKind: llmErr.kind,
          });
          breaker?.recordFailure();
          if (llmErr.kind === 'rate_limit' || llmErr.kind === 'auth' || !llmErr.fallbackEligible) {
            break;
          }
          if ((llmErr.kind === 'timeout' || llmErr.kind === 'unavailable') && retries < maxRetries) {
            retries++;
            await sleep(150 + Math.floor(Math.random() * 100));
            continue;
          }
          break;
        } finally {
          clearTimeout(timer);
        }
      }
    }

    throw new LlmUnavailableError(attempts);
  }
}

let router: ModelRouter | undefined;

export function getModelRouter(config: AppConfig = loadConfig(), providers?: LlmProvider[]): ModelRouter {
  if (!router || providers) {
    router = new ModelRouter(config, providers);
  }
  return router;
}

export function resetModelRouter(): void {
  router = undefined;
}