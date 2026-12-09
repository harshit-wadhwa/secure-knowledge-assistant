import '../config/loadDotenv.js';
import { loadConfig, resetConfigCache } from '../config/env.js';
import { getModelRouter, resetModelRouter } from '../modules/llm/router.js';
import { RouteSchema } from '../modules/agent/schemas.js';
import { classifyRoutePrompt } from '../modules/agent/prompts.js';

async function main(): Promise<void> {
  resetConfigCache();
  resetModelRouter();
  const config = loadConfig();
  const router = getModelRouter(config);
  const question = process.argv.slice(2).join(' ') || 'How many sick days do employees get?';
  const { system, user } = classifyRoutePrompt(question);
  const res = await router.invoke({
    task: 'classification',
    system,
    messages: [{ role: 'user', content: user }],
    responseSchema: RouteSchema,
    timeoutMs: config.LLM_DEFAULT_TIMEOUT_MS,
    requestId: `smoke_${Date.now()}`,
  });
  console.log(
    JSON.stringify(
      {
        provider: res.provider,
        model: res.model,
        fallbackUsed: res.fallbackUsed,
        parsed: res.parsed,
        latencyMs: res.latencyMs,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});