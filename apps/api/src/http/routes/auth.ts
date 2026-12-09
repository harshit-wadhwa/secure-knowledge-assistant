import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import type pg from 'pg';
import { z } from 'zod';
import type { AppConfig } from '../../config/env.js';
import { UNAUTHORIZED_MESSAGE } from '../../modules/auth/constants.js';
import { loginUser } from '../../modules/auth/users.service.js';
import type { AuthedRequest } from '../../modules/auth/middleware.js';
import type { AuthContext } from '../../modules/auth/authContext.js';
import { AuditService } from '../../modules/audit/audit.service.js';
import { strictBody } from '../validate.js';

const loginSchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(1).max(256),
  })
  .strict();

export function createAuthRouter(
  pool: pg.Pool,
  config: AppConfig,
  requireAuth: (req: Request, res: Response, next: () => void) => void,
): Router {
  const router = Router();
  const audit = new AuditService(pool);

  const loginLimiter = rateLimit({
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    max: config.LOGIN_RATE_LIMIT_MAX,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: 'rate_limited', message: 'Too many requests.' } },
  });

  router.post('/auth/login', loginLimiter, async (req, res) => {
    const requestId = res.locals.requestId as string;
    const body = strictBody(loginSchema, req.body);
    if (!body.ok) {
      await audit.log({
        requestId,
        channel: 'api',
        tool: 'auth',
        outcome: 'invalid_request',
        query: 'login',
      });
      res.status(400).json({
        error: { code: 'invalid_request', message: body.message },
        request_id: requestId,
      });
      return;
    }

    const result = await loginUser(pool, config, body.data.email, body.data.password);
    if (!result) {
      await audit.log({
        requestId,
        channel: 'api',
        tool: 'auth',
        outcome: 'unauthenticated',
        query: body.data.email,
      });
      res.status(401).json({
        error: { code: 'unauthorized', message: UNAUTHORIZED_MESSAGE },
        request_id: requestId,
      });
      return;
    }

    await audit.log({
      requestId,
      channel: 'api',
      tool: 'auth',
      outcome: 'answered',
      query: 'login',
    });

    res.json({
      access_token: result.accessToken,
      expires_in: result.expiresIn,
      request_id: requestId,
    });
  });

  router.get('/me', requireAuth, async (req, res) => {
    const auth = (req as AuthedRequest).auth as AuthContext;
    const requestId = res.locals.requestId as string;
    const { rows } = await pool.query<{ slug: string; name: string }>(
      `SELECT slug, name FROM teams WHERE id = $1`,
      [auth.teamId],
    );
    const team = rows[0];
    res.json({
      request_id: requestId,
      team: team ? { slug: team.slug, name: team.name } : { slug: auth.teamSlug, name: auth.teamSlug },
      role: auth.role ?? 'member',
    });
  });

  return router;
}