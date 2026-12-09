import { END, START, StateGraph } from '@langchain/langgraph';
import { loadConfig } from '../../config/env.js';
import {
  generateAnswer,
  refuse,
  respondNonKb,
  retrieve,
  rewriteQuery,
  routeQuestion,
  validateRetrieval,
  verifyCitations,
} from './nodes.js';
import { AgentGraphState, type AgentGraphStateType } from './state.js';

export function buildAgentGraph(maxRewrites = loadConfig().AGENT_MAX_REWRITES) {
  const g = new StateGraph(AgentGraphState)
    .addNode('route_question', routeQuestion)
    .addNode('respond_non_kb', respondNonKb)
    .addNode('retrieve', retrieve)
    .addNode('validate_retrieval', validateRetrieval)
    .addNode('rewrite_query', rewriteQuery)
    .addNode('generate_answer', generateAnswer)
    .addNode('verify_citations', verifyCitations)
    .addNode('refuse', refuse)
    .addEdge(START, 'route_question')
    .addConditionalEdges('route_question', (state: AgentGraphStateType) =>
      state.route === 'kb_question' ? 'retrieve' : 'respond_non_kb',
    )
    .addEdge('respond_non_kb', END)
    .addEdge('retrieve', 'validate_retrieval')
    .addConditionalEdges('validate_retrieval', (state: AgentGraphStateType) => {
      if (state.validation === 'sufficient') return 'generate_answer';
      if (state.rewriteCount < maxRewrites) return 'rewrite_query';
      return 'refuse';
    })
    .addEdge('rewrite_query', 'retrieve')
    .addEdge('generate_answer', 'verify_citations')
    .addConditionalEdges('verify_citations', (state: AgentGraphStateType) =>
      state.outcome === 'answered' ? END : 'refuse',
    )
    .addEdge('refuse', END);

  return g.compile();
}

let compiled: ReturnType<typeof buildAgentGraph> | undefined;

export function getCompiledAgentGraph(): ReturnType<typeof buildAgentGraph> {
  if (!compiled) compiled = buildAgentGraph();
  return compiled;
}

export function resetCompiledAgentGraph(): void {
  compiled = undefined;
}

export function exportAgentGraphMermaid(): string {
  const graph = getCompiledAgentGraph();
  return graph.getGraph().drawMermaid();
}