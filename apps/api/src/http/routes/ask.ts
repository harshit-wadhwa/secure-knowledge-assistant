import { AskRequestSchema } from '@ska/contracts';
import { Router, type Request, type Response } from 'express';
import type pg from 'pg';
import { AuditService } from '../../modules/audit/audit.service.js';
import type { AgentService } from '../../modules/agent/agent.service.js';
import { getAgentService } from '../../modules/agent/agent.service.js';
import type { ChatService } from '../../modules/chat/chat.service.js';
import { ChatConversationNotFoundError, getChatService } from '../../modules/chat/chat.service.js';
import { NOT_FOUND_MESSAGE } from '../../modules/auth/constants.js';
import { LlmUnavailableError } from '../../modules/llm/errors.js';
import { mapAskResponse } from '../mapAskResponse.js';
import { strictBody } from '../validate.js';

export function createAskRouter(
  pool: pg.Pool,
  requireAuth: (req: Request, res: Response, next: () => void) => void,
  agent: AgentService = getAgentService(),
  chat: ChatService = getChatService(pool),
): Router {
  const router = Router();
  const audit = new AuditService(pool);

  router.post('/ask', requireAuth, async (req, res, next) => {
    const auth = res.locals.auth!;
    const requestId = res.locals.requestId as string;
    const started = Date.now();
    const body = strictBody(AskRequestSchema, req.body);
    if (!body.ok) {
      await audit.log({
        requestId,
        channel: 'api',
        tool: 'ask',
        teamId: auth.teamId,
        principalType: auth.principal.type,
        principalRef: auth.principal.id,
        query: 'invalid',
        outcome: 'invalid_request',
      });
      res.status(400).json({
        error: { code: 'invalid_request', message: body.message },
        request_id: requestId,
      });
      return;
    }

    try {
      const result = await agent.ask(auth, body.data.question);
      let exchange;
      try {
        exchange = await chat.persistExchange(
          auth,
          body.data.conversation_id,
          body.data.question,
          result,
        );
      } catch (persistErr) {
        if (persistErr instanceof ChatConversationNotFoundError) {
          res.status(404).json({
            error: { code: 'not_found', message: NOT_FOUND_MESSAGE },
            request_id: requestId,
          });
          return;
        }
        throw persistErr;
      }
      await audit.log({
        requestId,
        channel: 'api',
        tool: 'ask',
        teamId: auth.teamId,
        principalType: auth.principal.type,
        principalRef: auth.principal.id,
        query: body.data.question,
        outcome: result.answerable ? 'answered' : 'refused',
        resultCount: result.citations.length,
        latencyMs: Date.now() - started,
      });
      res.json({
        ...mapAskResponse(result),
        ...exchange,
      });
    } catch (err) {
      if (err instanceof LlmUnavailableError) {
        await audit.log({
          requestId,
          channel: 'api',
          tool: 'ask',
          teamId: auth.teamId,
          principalType: auth.principal.type,
          principalRef: auth.principal.id,
          query: body.data.question,
          outcome: 'error',
          latencyMs: Date.now() - started,
          internalReason: 'llm_unavailable',
        });
      }
      next(err);
    }
  });

  return router;
}