import '../../config/loadDotenv.js';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { errorHandler } from '../errors.js';
import { loadConfig } from '../../config/env.js';
import type { AgentAskResult } from '../../modules/agent/agent.service.js';
import { AgentService } from '../../modules/agent/agent.service.js';
import { LlmUnavailableError } from '../../modules/llm/errors.js';
import { createTestChatServiceStub } from '../../modules/chat/testChat.stub.js';
import { createAskRouter } from './ask.js';

const answered: AgentAskResult = {
  requestId: 'req_stub',
  answerable: true,
  answer: 'Employees receive 12 paid sick days per year [1].',
  citations: [
    {
      ref: 1,
      document_id: '00000000-0000-4000-8000-000000000001',
      document_title: 'Leave Policy',
      section_id: '00000000-0000-4000-8000-000000000002',
      section_heading: 'Sick Leave',
      section_path: 'Leave > Sick Leave',
      version: '1.0',
      effective_date: '2025-01-01',
      page_start: 1,
      page_end: 1,
      snippet: '12 paid sick days',
    },
  ],
  meta: { rewritten: false },
  trace: [],
};

function mockAgent(ask: AgentService['ask']): AgentService {
  return { ask: vi.fn(ask) } as unknown as AgentService;
}

function authedApp(agent: AgentService, requestId = 'req_test'): express.Application {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    res.locals.requestId = requestId;
    res.locals.auth = {
      requestId,
      principal: { type: 'test' as const, id: 'p1' },
      teamId: '00000000-0000-4000-8000-000000000010',
      teamSlug: 'hr',
    };
    next();
  });
  app.use(
    createAskRouter(
      { query: async () => undefined } as never,
      (_r, _res, next) => next(),
      agent,
      createTestChatServiceStub() as never,
    ),
  );
  app.use(errorHandler);
  return app;
}

describe('POST /ask', () => {
  it('returns 401 without credentials', async () => {
    const app = createApp(loadConfig(process.env));
    const res = await request(app).post('/ask').send({ question: 'How many sick days?' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid or missing credentials.');
  });

  it('rejects unknown team field with 400', async () => {
    const agent = mockAgent(async () => answered);
    const res = await request(authedApp(agent))
      .post('/ask')
      .send({ question: 'test', team: 'finance' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('team');
  });

  it('returns mapped response from AgentService', async () => {
    const agent = mockAgent(async (ctx, question) => ({
      ...answered,
      requestId: ctx.requestId,
      answer: `Answered: ${question}`,
    }));
    const res = await request(authedApp(agent)).post('/ask').send({ question: 'How many sick days?' });
    expect(res.status).toBe(200);
    expect(res.body.request_id).toBe('req_test');
    expect(res.body.answerable).toBe(true);
    expect(res.body.citations).toHaveLength(1);
    expect(res.body.citations[0].document_title).toBe('Leave Policy');
    expect(res.body.meta.rewritten).toBe(false);
  });

  it('maps LLM outage to 503', async () => {
    const agent = mockAgent(async () => {
      throw new LlmUnavailableError([]);
    });
    const res = await request(authedApp(agent, 'req_503')).post('/ask').send({ question: 'test question here' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('service_unavailable');
    expect(res.body.request_id).toBe('req_503');
  });
});