import type { AppConfig } from '../../config/env.js';
import { loadConfig } from '../../config/env.js';
import type { AuthContext } from '../auth/authContext.js';
import { getKnowledgeService, type KnowledgeService } from '../knowledge/knowledge.service.js';
import { getModelRouter } from '../llm/router.js';
import { REFUSAL_ANSWER } from './constants.js';
import { getCompiledAgentGraph } from './graph.js';
import type { AgentCitation } from './citations.js';
import type { AgentKnowledgePort, AgentRuntime } from './runtime.js';

export type AgentAskResult = {
  requestId: string;
  answerable: boolean;
  answer: string;
  citations: AgentCitation[];
  meta: { rewritten: boolean };
  trace: Record<string, unknown>[];
};

export class AgentService {
  constructor(
    private readonly knowledge: AgentKnowledgePort,
    private readonly config: AppConfig = loadConfig(),
    private readonly router = getModelRouter(config),
  ) {}

  static create(knowledge: KnowledgeService, config?: AppConfig): AgentService {
    return new AgentService(knowledge, config);
  }

  async ask(ctx: AuthContext, question: string): Promise<AgentAskResult> {
    const trimmed = question.trim();
    if (!trimmed) {
      throw new Error('Question is required');
    }

    const runtime: AgentRuntime = {
      auth: ctx,
      requestId: ctx.requestId,
      config: this.config,
      knowledge: this.knowledge,
      router: this.router,
    };

    const graph = getCompiledAgentGraph();
    const state = await graph.invoke(
      {
        question: trimmed,
        currentQuery: trimmed,
        rewriteCount: 0,
      },
      {
        configurable: { agentRuntime: runtime },
        recursionLimit: 12,
      },
    );

    if (state.outcome === 'answered') {
      return {
        requestId: ctx.requestId,
        answerable: true,
        answer: state.finalAnswer ?? '',
        citations: (state.finalCitations ?? []) as AgentCitation[],
        meta: { rewritten: state.rewriteCount > 0 },
        trace: state.trace,
      };
    }

    if (state.outcome === 'non_kb') {
      return {
        requestId: ctx.requestId,
        answerable: false,
        answer: state.finalAnswer ?? '',
        citations: [],
        meta: { rewritten: false },
        trace: state.trace,
      };
    }

    return {
      requestId: ctx.requestId,
      answerable: false,
      answer: state.finalAnswer ?? REFUSAL_ANSWER,
      citations: [],
      meta: { rewritten: state.rewriteCount > 0 },
      trace: state.trace,
    };
  }
}

let agentService: AgentService | undefined;

export function getAgentService(config?: AppConfig): AgentService {
  if (!agentService) {
    const cfg = config ?? loadConfig();
    agentService = AgentService.create(getKnowledgeService(cfg), cfg);
  }
  return agentService;
}

export function resetAgentService(): void {
  agentService = undefined;
}