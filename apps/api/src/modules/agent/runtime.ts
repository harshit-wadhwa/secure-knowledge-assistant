import type { RunnableConfig } from '@langchain/core/runnables';
import type { AppConfig } from '../../config/env.js';
import type { AuthContext } from '../auth/authContext.js';
import type { KnowledgeService } from '../knowledge/knowledge.service.js';
import type { ModelRouter } from '../llm/router.js';

export type AgentKnowledgePort = Pick<KnowledgeService, 'search'>;

export type AgentRuntime = {
  auth: AuthContext;
  requestId: string;
  config: AppConfig;
  knowledge: AgentKnowledgePort;
  router: ModelRouter;
};

export function getAgentRuntime(config: RunnableConfig): AgentRuntime {
  const cfg = config.configurable?.agentRuntime as AgentRuntime | undefined;
  if (!cfg) {
    throw new Error('Agent runtime config missing');
  }
  return cfg;
}