import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

    DATABASE_URL: z.string().url(),

    API_KEY_PEPPER: z.string().min(32),
    JWT_SECRET: z.string().min(32),
    JWT_ISSUER: z.string().default('ska'),
    JWT_AUDIENCE: z.string().default('ska-clients'),
    JWT_TTL_SECONDS: z.coerce.number().int().positive().default(3600),
    AUTH_METHODS: z
      .string()
      .default('api_key,jwt')
      .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean)),

    CORS_ALLOWED_ORIGINS: z
      .string()
      .default('')
      .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean)),

    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(60),
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),

    GROQ_API_KEY: z.string().optional(),
    GEMINI_API_KEY: z.string().optional(),
    LLM_FALLBACK_ENABLED: z
      .string()
      .default('true')
      .transform((v) => v === 'true' || v === '1'),
    LLM_DEFAULT_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
    LLM_DEFAULT_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(1),
    LLM_CB_FAILURE_THRESHOLD: z.coerce.number().int().positive().default(3),
    LLM_CB_COOLDOWN_MS: z.coerce.number().int().positive().default(30_000),

    EMBEDDING_PROVIDER: z.enum(['local', 'gemini', 'fake']).default('local'),
    EMBEDDING_MODEL: z.string().default('Xenova/bge-base-en-v1.5'),
    EMBEDDING_DIM: z.coerce.number().int().positive().default(768),
    RERANK_PROVIDER: z.enum(['local', 'llm', 'none']).default('local'),
    RERANK_MODEL: z.string().default('Xenova/bge-reranker-base'),
    RERANK_CANDIDATES: z.coerce.number().int().positive().default(20),
    RETRIEVAL_TOP_K: z.coerce.number().int().positive().default(5),
    RETRIEVAL_MIN_RERANK_SCORE: z.coerce.number().min(0).max(1).default(0.35),
    RETRIEVAL_HYBRID_ENABLED: z
      .string()
      .default('false')
      .transform((v) => v === 'true' || v === '1'),

    AGENT_MAX_REWRITES: z.coerce.number().int().min(0).max(1).default(1),
    AGENT_ESCALATE_COMPLEX: z
      .string()
      .default('false')
      .transform((v) => v === 'true' || v === '1'),

    CORPUS_DIR: z.string().default('./corpus'),
    HF_HOME: z.string().default('./.cache/models'),
    PREFETCH_LOCAL_MODELS: z
      .string()
      .default('false')
      .transform((v) => v === 'true' || v === '1'),
  })
  .superRefine((data, ctx) => {
    if (data.EMBEDDING_DIM !== 768) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'EMBEDDING_DIM must be 768 for the pgvector schema',
        path: ['EMBEDDING_DIM'],
      });
    }
  });

export type AppConfig = z.infer<typeof envSchema>;

let cached: AppConfig | undefined;

export function resetConfigCache(): void {
  cached = undefined;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (cached) return cached;
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  cached = parsed.data;
  return parsed.data;
}

export function activeEmbeddingModelId(config: AppConfig): string {
  if (config.EMBEDDING_PROVIDER === 'fake') {
    return 'fake:hash-v1';
  }
  return config.EMBEDDING_PROVIDER === 'local'
    ? `local:${config.EMBEDDING_MODEL}`
    : `gemini:${config.EMBEDDING_MODEL}`;
}