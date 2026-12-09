import type { RunnableConfig } from '@langchain/core/runnables';
import { buildAnswerAndCitations, formatChunksForLlm } from './citations.js';
import { NON_KB_ANSWER, REFUSAL_ANSWER } from './constants.js';
import {
  classifyRoutePrompt,
  generateAnswerPrompt,
  gradeRetrievalPrompt,
  rewriteQueryPrompt,
} from './prompts.js';
import { getAgentRuntime } from './runtime.js';
import { AnswerSchema, GradeSchema, RewriteSchema, RouteSchema } from './schemas.js';
import type { AgentGraphStateType } from './state.js';

function trace(node: string, data?: Record<string, unknown>): Record<string, unknown>[] {
  return [{ node, ...(data ?? {}) }];
}

export async function routeQuestion(
  state: AgentGraphStateType,
  config: RunnableConfig,
): Promise<Partial<AgentGraphStateType>> {
  const runtime = getAgentRuntime(config);
  const { system, user } = classifyRoutePrompt(state.question);
  try {
    const res = await runtime.router.invoke({
      task: 'classification',
      system,
      messages: [{ role: 'user', content: user }],
      responseSchema: RouteSchema,
      temperature: 0,
      timeoutMs: runtime.config.LLM_DEFAULT_TIMEOUT_MS,
      requestId: runtime.requestId,
    });
    const parsed = RouteSchema.parse(res.parsed);
    return {
      route: parsed.route,
      topic: parsed.topic,
      trace: trace('route_question', { route: parsed.route, topic: parsed.topic }),
    };
  } catch {
    return {
      route: 'kb_question',
      trace: trace('route_question', { route: 'kb_question', defaulted: true }),
    };
  }
}

export function respondNonKb(state: AgentGraphStateType): Partial<AgentGraphStateType> {
  return {
    outcome: 'non_kb',
    finalAnswer: NON_KB_ANSWER,
    finalCitations: [],
    trace: trace('respond_non_kb'),
  };
}

export async function retrieve(
  state: AgentGraphStateType,
  config: RunnableConfig,
): Promise<Partial<AgentGraphStateType>> {
  const runtime = getAgentRuntime(config);
  const query = state.currentQuery?.trim() || state.question;
  const hits = await runtime.knowledge.search(runtime.auth, query);
  return {
    candidates: hits,
    trace: trace('retrieve', { query, count: hits.length }),
  };
}

export async function validateRetrieval(
  state: AgentGraphStateType,
  config: RunnableConfig,
): Promise<Partial<AgentGraphStateType>> {
  const runtime = getAgentRuntime(config);
  const best = state.candidates[0]?.score ?? 0;
  if (state.candidates.length === 0 || best < runtime.config.RETRIEVAL_MIN_RERANK_SCORE) {
    return {
      validation: 'insufficient',
      trace: trace('validate_retrieval', { validation: 'insufficient', gate: true }),
    };
  }

  const { system, user } = gradeRetrievalPrompt(state.question, formatChunksForLlm(state.candidates));
  const res = await runtime.router.invoke({
    task: 'classification',
    system,
    messages: [{ role: 'user', content: user }],
    responseSchema: GradeSchema,
    temperature: 0,
    timeoutMs: runtime.config.LLM_DEFAULT_TIMEOUT_MS,
    requestId: runtime.requestId,
  });
  const parsed = GradeSchema.parse(res.parsed);
  return {
    validation: parsed.validation,
    trace: trace('validate_retrieval', { validation: parsed.validation, gate: false }),
  };
}

export async function rewriteQuery(
  state: AgentGraphStateType,
  config: RunnableConfig,
): Promise<Partial<AgentGraphStateType>> {
  const runtime = getAgentRuntime(config);
  const { system, user } = rewriteQueryPrompt(state.question);
  const res = await runtime.router.invoke({
    task: 'query_rewrite',
    system,
    messages: [{ role: 'user', content: user }],
    responseSchema: RewriteSchema,
    temperature: 0.1,
    timeoutMs: runtime.config.LLM_DEFAULT_TIMEOUT_MS,
    requestId: runtime.requestId,
  });
  const parsed = RewriteSchema.parse(res.parsed);
  return {
    currentQuery: parsed.query.trim(),
    rewriteCount: state.rewriteCount + 1,
    trace: trace('rewrite_query', { query: parsed.query }),
  };
}

export async function generateAnswer(
  state: AgentGraphStateType,
  config: RunnableConfig,
): Promise<Partial<AgentGraphStateType>> {
  const runtime = getAgentRuntime(config);
  const task =
    runtime.config.AGENT_ESCALATE_COMPLEX && state.question.length > 500
      ? 'complex_reasoning'
      : 'answer_generation';
  const { system, user } = generateAnswerPrompt(state.question, formatChunksForLlm(state.candidates));
  const res = await runtime.router.invoke({
    task,
    system,
    messages: [{ role: 'user', content: user }],
    responseSchema: AnswerSchema,
    temperature: 0.2,
    maxOutputTokens: 900,
    timeoutMs: runtime.config.LLM_DEFAULT_TIMEOUT_MS,
    requestId: runtime.requestId,
  });
  const parsed = AnswerSchema.parse(res.parsed);
  return {
    answerPayload: parsed,
    trace: trace('generate_answer', { answerable: parsed.answerable, segments: parsed.segments.length }),
  };
}

export function verifyCitations(state: AgentGraphStateType): Partial<AgentGraphStateType> {
  const payload = state.answerPayload;
  if (!payload?.answerable) {
    return { outcome: 'refused', trace: trace('verify_citations', { valid: false, reason: 'not_answerable' }) };
  }
  const built = buildAnswerAndCitations(state.candidates, payload);
  if (!built) {
    return { outcome: 'refused', trace: trace('verify_citations', { valid: false, reason: 'bad_citations' }) };
  }
  return {
    outcome: 'answered',
    finalAnswer: built.answer,
    finalCitations: built.citations,
    trace: trace('verify_citations', { valid: true, citationCount: built.citations.length }),
  };
}

export function refuse(state: AgentGraphStateType): Partial<AgentGraphStateType> {
  return {
    outcome: 'refused',
    finalAnswer: REFUSAL_ANSWER,
    finalCitations: [],
    trace: trace('refuse'),
  };
}