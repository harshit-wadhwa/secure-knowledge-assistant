import { Router } from 'express';
import type { AppConfig } from '../../config/env.js';
import { getPool } from '../../db/pool.js';
import { runReadyChecks } from '../../db/ready.js';

export function createHealthRouter(config: AppConfig): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  router.get('/ready', async (req, res) => {
    const pool = getPool(config);
    const client = await pool.connect();
    try {
      const checks = await runReadyChecks(client, config);
      const ok = checks.database && checks.migrations && checks.embeddingModelGuard;
      if (!ok) {
        req.log?.warn({ checks }, 'ready check failed');
      }
      res.status(ok ? 200 : 503).json({
        status: ok ? 'ok' : 'degraded',
        checks,
      });
    } catch (err) {
      req.log?.error({ err }, 'ready check error');
      res.status(503).json({
        status: 'degraded',
        checks: {
          database: false,
          migrations: false,
          embeddingModelGuard: false,
        },
      });
    } finally {
      client.release();
    }
  });

  return router;
}