import { Router, type Request, type Response } from 'express';
import type pg from 'pg';
import { NOT_FOUND_MESSAGE } from '../../modules/auth/constants.js';
import type { ChatService } from '../../modules/chat/chat.service.js';
import { getChatService } from '../../modules/chat/chat.service.js';

export function createChatRouter(
  pool: pg.Pool,
  requireAuth: (req: Request, res: Response, next: () => void) => void,
  chat: ChatService = getChatService(pool),
): Router {
  const router = Router();

  router.get('/conversations/latest/messages', requireAuth, async (req, res) => {
    const auth = res.locals.auth!;
    const requestId = res.locals.requestId as string;
    const data = await chat.getLatestConversationMessages(auth);
    res.json({ request_id: requestId, ...data });
  });

  router.get('/conversations/:conversationId/messages', requireAuth, async (req, res) => {
    const auth = res.locals.auth!;
    const requestId = res.locals.requestId as string;
    const conversationId =
      typeof req.params.conversationId === 'string' ? req.params.conversationId : '';
    try {
      const messages = await chat.listConversationMessages(auth, conversationId);
      res.json({ request_id: requestId, conversation_id: conversationId, messages });
    } catch {
      res.status(404).json({
        error: { code: 'not_found', message: NOT_FOUND_MESSAGE },
        request_id: requestId,
      });
    }
  });

  return router;
}