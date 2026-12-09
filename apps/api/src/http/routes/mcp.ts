import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type pg from 'pg';
import type { AppConfig } from '../../config/env.js';
import { UNAUTHORIZED_MESSAGE } from '../../modules/auth/constants.js';
import { AuthRegistry } from '../../modules/auth/registry.js';
import { AuditService } from '../../modules/audit/audit.service.js';
import { createMcpServer } from '../../modules/mcp/createMcpServer.js';

export function createMcpRouter(pool: pg.Pool, config: AppConfig): Router {
  const router = Router();
  const registry = new AuthRegistry(pool, config);
  const audit = new AuditService(pool);

  const handleMcp = async (req: Request, res: Response): Promise<void> => {
    const requestId = (res.locals.requestId as string) ?? `req_${randomUUID()}`;
    const ctx = await registry.authenticate(req.headers, requestId);
    if (!ctx) {
      await audit.log({
        requestId,
        channel: 'mcp',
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

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    const mcpServer = createMcpServer(async () => ctx, config, pool);

    try {
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      req.log?.error({ err }, 'mcp request failed');
      if (!res.headersSent) {
        res.status(500).json({
          error: { code: 'internal_error', message: 'An unexpected error occurred.' },
          request_id: requestId,
        });
      }
    } finally {
      await mcpServer.close().catch(() => undefined);
    }
  };

  router.all('/mcp', handleMcp);
  return router;
}