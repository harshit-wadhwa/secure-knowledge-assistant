import cors from 'cors';
import express from 'express';
import type { Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { AppConfig } from './config/env.js';
import { loadConfig } from './config/env.js';
import { getPool } from './db/pool.js';
import { errorHandler } from './http/errors.js';
import { requestIdMiddleware } from './http/requestId.js';
import { createAuthRouter } from './http/routes/auth.js';
import { createHealthRouter } from './http/routes/health.js';
import { createAskRouter } from './http/routes/ask.js';
import { createChatRouter } from './http/routes/chat.js';
import { createKnowledgeRouter } from './http/routes/knowledge.js';
import { createMcpRouter } from './http/routes/mcp.js';
import type { AgentService } from './modules/agent/agent.service.js';
import type { ChatService } from './modules/chat/chat.service.js';
import { createAuthMiddleware } from './modules/auth/middleware.js';

export type CreateAppDeps = {
  agentService?: AgentService;
  chatService?: ChatService;
};

export function createApp(
  config: AppConfig = loadConfig(),
  deps: CreateAppDeps = {},
): express.Application {
  const app = express();
  const pool = getPool(config);
  const { requireAuth } = createAuthMiddleware(pool, config);

  app.disable('x-powered-by');
  app.use(helmet());
  if (config.CORS_ALLOWED_ORIGINS.length > 0) {
    app.use(
      cors({
        origin: config.CORS_ALLOWED_ORIGINS,
        credentials: true,
      }),
    );
  }
  app.use(requestIdMiddleware);
  app.use(
    pinoHttp({
      level: config.LOG_LEVEL,
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers["x-api-key"]',
          'req.headers.cookie',
          '*.password',
          '*.token',
        ],
        censor: '[REDACTED]',
      },
      customProps: (_req: Request, res: Response) => ({
        request_id: res.locals.requestId,
      }),
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  app.use(
    rateLimit({
      windowMs: config.RATE_LIMIT_WINDOW_MS,
      max: config.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.use(createHealthRouter(config));
  app.use(createAuthRouter(pool, config, requireAuth));
  app.use(createAskRouter(pool, requireAuth, deps.agentService, deps.chatService));
  app.use(createChatRouter(pool, requireAuth, deps.chatService));
  app.use(createKnowledgeRouter(pool, requireAuth));
  app.use(createMcpRouter(pool, config));

  app.use((_req, res) => {
    res.status(404).json({
      error: { code: 'not_found', message: 'Not found.' },
      request_id: res.locals.requestId,
    });
  });

  app.use(errorHandler);

  return app;
}