import type { NextFunction, Request, Response } from 'express';
import type pg from 'pg';
import type { AppConfig } from '../../config/env.js';
import { AuditService } from '../audit/audit.service.js';
import { UNAUTHORIZED_MESSAGE } from './constants.js';
import type { AuthContext } from './authContext.js';
import { AuthRegistry } from './registry.js';

export type AuthedRequest = Request & { auth: AuthContext };

export function createAuthMiddleware(pool: pg.Pool, config: AppConfig) {
  const registry = new AuthRegistry(pool, config);
  const audit = new AuditService(pool);

  const requireAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const requestId = res.locals.requestId as string;
    const ctx = await registry.authenticate(req.headers, requestId);
    if (!ctx) {
      await audit.log({
        requestId,
        channel: 'api',
        tool: 'auth',
        outcome: 'unauthenticated',
        query: req.path,
      });
      res.status(401).json({
        error: { code: 'unauthorized', message: UNAUTHORIZED_MESSAGE },
        request_id: requestId,
      });
      return;
    }
    res.locals.auth = ctx;
    (req as AuthedRequest).auth = ctx;
    next();
  };

  return { requireAuth, registry };
}