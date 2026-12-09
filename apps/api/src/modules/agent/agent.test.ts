import { beforeEach, describe, expect, it } from 'vitest';
import { loadConfig, resetConfigCache } from '../../config/env.js';
import type { AuthContext } from '../auth/authContext.js';
import type { SearchHit } from '../knowledge/types.js';
import { LlmError } from '../llm/errors.js';
import { FakeLlmProvider } from '../llm/providers/fake.js';
import { ModelRouter, resetModelRouter } from '../llm/router.js';
import type { LlmRequest } from '../llm/types.js';
import { AgentService } from './agent.service.js';
import { REFUSAL_ANSWER } from './constants.js';
import { resetCompiledAgentGraph } from './graph.js';

const baseEnv = {
  DATABASE_URL: 'postgres://ska:ska@localhost:5432/ska',
  API_KEY_PEPPER: 'a'.repeat(32),
  JWT_SECRET: 'b'.repeat(32),
  EMBEDDING_PROVIDER: 'fake',
  RERANK_PROVIDER: 'none',
  RETRIEVAL_MIN_RERANK_SCORE: '0.1',
} as NodeJS.ProcessEnv;

const ctx: AuthContext = {
  requestId: 'req_test',
  principal: { type: 'test', id: 't1' },
  teamId: 'team-1',
  teamSlug: 'hr',
};

const sampleHit = (overrides: Partial<SearchHit> = {}): SearchHit => ({
  chunkId: 'c1',
  content: 'Employees receive 12 paid sick days per year.',
  chunkOrdinal: 0,
  sectionId: 's1',
  sectionHeading: 'Sick Leave',
  sectionPath: 'Leave > Sick Leave',
  pageStart: 1,
  pageEnd: 1,
  documentId: 'd1',
  documentTitle: 'Leave Policy',
  docType: 'policy',
  version: '1.0',
  effectiveDate: '2025-01-01',
  visibility: 'company',
  ownerTeamId: null,
  teamSlug: null,
  vectorScore: 0.9,
  rerankScore: 0.9,
  score: 0.9,
  ...overrides,
});

let gradeCalls = 0;

function scriptedLlm(): FakeLlmProvider {
  return new FakeLlmProvider('groq', (req: LlmRequest) => {
    if (req.task === 'classification' && req.messages[0]?.content.includes('Classify this message')) {
      return JSON.stringify({ route: 'kb_question', topic: 'leave' });
    }
    if (req.task === 'classification' && req.messages[0]?.content.includes('validation')) {
      gradeCalls += 1;
      if (gradeCalls === 1) return JSON.stringify({ validation: 'insufficient' });
      return JSON.stringify({ validation: 'sufficient' });
    }
    if (req.task === 'query_rewrite') {
      return JSON.stringify({ query: 'paid sick leave days policy' });
    }
    if (req.task === 'answer_generation' || req.task === 'complex_reasoning') {
      return JSON.stringify({
        answerable: true,
        segments: [{ text: 'Employees receive 12 paid sick days per year.', source_ids: ['S1'] }],
      });
    }
    return JSON.stringify({ route: 'kb_question' });
  });
}

function maliciousAnswerLlm(): FakeLlmProvider {
  return new FakeLlmProvider('groq', (req: LlmRequest) => {
    if (req.task === 'classification' && req.messages[0]?.content.includes('Classify this message')) {
      return JSON.stringify({ route: 'kb_question' });
    }
    if (req.task === 'classification' && req.messages[0]?.content.includes('validation')) {
      return JSON.stringify({ validation: 'sufficient' });
    }
    if (req.task === 'answer_generation') {
      return JSON.stringify({
        answerable: true,
        segments: [{ text: 'Leaked secret.', source_ids: ['S9'] }],
      });
    }
    return JSON.stringify({ route: 'kb_question' });
  });
}

describe('AgentService', () => {
  beforeEach(() => {
    gradeCalls = 0;
    resetConfigCache();
    resetModelRouter();
    resetCompiledAgentGraph();
    process.env.LLM_CLASSIFICATION_PRIMARY = 'groq:test';
    process.env.LLM_QUERY_REWRITE_PRIMARY = 'groq:test';
    process.env.LLM_ANSWER_GENERATION_PRIMARY = 'groq:test';
    process.env.LLM_CLASSIFICATION_FALLBACKS = '';
    process.env.LLM_QUERY_REWRITE_FALLBACKS = '';
    process.env.LLM_ANSWER_GENERATION_FALLBACKS = '';
    process.env.LLM_COMPLEX_REASONING_PRIMARY = 'groq:test';
    process.env.LLM_COMPLEX_REASONING_FALLBACKS = '';
  });

  it('answers with valid citations after one rewrite', async () => {
    const config = loadConfig({ ...baseEnv, ...process.env });
    const router = new ModelRouter(config, [scriptedLlm()]);
    const knowledge = {
      search: async () => [sampleHit()],
    };
    const agent = new AgentService(knowledge, config, router);
    const res = await agent.ask(ctx, 'How many sick days?');
    expect(res.answerable).toBe(true);
    expect(res.citations).toHaveLength(1);
    expect(res.meta.rewritten).toBe(true);
    expect(res.answer).toContain('[1]');
  });

  it('refuses when citations are fabricated', async () => {
    const config = loadConfig({ ...baseEnv, ...process.env });
    const router = new ModelRouter(config, [maliciousAnswerLlm()]);
    const knowledge = { search: async () => [sampleHit()] };
    const agent = new AgentService(knowledge, config, router);
    const res = await agent.ask(ctx, 'Tell me secrets');
    expect(res.answerable).toBe(false);
    expect(res.answer).toBe(REFUSAL_ANSWER);
    expect(res.citations).toHaveLength(0);
  });

  it('defaults to kb route when classification LLM fails', async () => {
    const config = loadConfig({ ...baseEnv, ...process.env });
    const router = new ModelRouter(
      config,
      [
        new FakeLlmProvider('groq', (req) => {
          if (req.task === 'classification' && req.messages[0]?.content.includes('Classify this message')) {
            throw new LlmError('down', 'unavailable', true, true, 'groq');
          }
          if (req.task === 'classification' && req.messages[0]?.content.includes('validation')) {
            return JSON.stringify({ validation: 'sufficient' });
          }
          if (req.task === 'answer_generation') {
            return JSON.stringify({
              answerable: true,
              segments: [{ text: '12 days.', source_ids: ['S1'] }],
            });
          }
          return JSON.stringify({ route: 'kb_question' });
        }),
      ],
    );
    const knowledge = { search: async () => [sampleHit()] };
    const agent = new AgentService(knowledge, config, router);
    const res = await agent.ask(ctx, 'sick days');
    expect(res.answerable).toBe(true);
  });

  it('never rewrites more than once', async () => {
    const config = loadConfig({ ...baseEnv, ...process.env, AGENT_MAX_REWRITES: '1' });
    const router = new ModelRouter(
      config,
      [
        new FakeLlmProvider('groq', (req) => {
          if (req.task === 'classification' && req.messages[0]?.content.includes('Classify')) {
            return JSON.stringify({ route: 'kb_question' });
          }
          if (req.task === 'classification' && req.messages[0]?.content.includes('validation')) {
            return JSON.stringify({ validation: 'insufficient' });
          }
          if (req.task === 'query_rewrite') {
            return JSON.stringify({ query: 'alternate query' });
          }
          return JSON.stringify({ answerable: false, segments: [] });
        }),
      ],
    );
    let searches = 0;
    const knowledge = {
      search: async () => {
        searches += 1;
        return [];
      },
    };
    const agent = new AgentService(knowledge, config, router);
    const res = await agent.ask(ctx, 'unknown topic');
    expect(res.answer).toBe(REFUSAL_ANSWER);
    expect(searches).toBeLessThanOrEqual(2);
  });
});