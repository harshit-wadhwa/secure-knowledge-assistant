import { Router, type Request, type Response } from 'express';
import type pg from 'pg';
import { z } from 'zod';
import { NOT_FOUND_MESSAGE } from '../../modules/auth/constants.js';
import { AuditService } from '../../modules/audit/audit.service.js';
import { getKnowledgeService } from '../../modules/knowledge/knowledge.service.js';
import { strictBody } from '../validate.js';

const searchBodySchema = z
  .object({
    query: z.string().trim().min(1).max(1000),
    top_k: z.number().int().min(1).max(10).optional(),
  })
  .strict();

const listQuerySchema = z.object({
  query: z.string().optional(),
  doc_type: z.string().optional(),
  include_sections: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
});

const sectionQuerySchema = z.object({
  document_id: z.string().uuid(),
});

export function createKnowledgeRouter(
  pool: pg.Pool,
  requireAuth: (req: Request, res: Response, next: () => void) => void,
): Router {
  const router = Router();
  const knowledge = getKnowledgeService();
  const audit = new AuditService(pool);

  router.post('/search', requireAuth, async (req, res) => {
    const auth = res.locals.auth!;
    const requestId = res.locals.requestId as string;
    const started = Date.now();
    const body = strictBody(searchBodySchema, req.body);
    if (!body.ok) {
      await audit.log({
        requestId,
        channel: 'api',
        tool: 'search_knowledge',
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

    const hits = await knowledge.search(auth, body.data.query, body.data.top_k);
    await audit.log({
      requestId,
      channel: 'api',
      tool: 'search_knowledge',
      teamId: auth.teamId,
      principalType: auth.principal.type,
      principalRef: auth.principal.id,
      query: body.data.query,
      outcome: hits.length ? 'results' : 'no_results',
      resultCount: hits.length,
      latencyMs: Date.now() - started,
    });

    res.json({ request_id: requestId, results: hits });
  });

  router.get('/sources', requireAuth, async (req, res) => {
    const auth = res.locals.auth!;
    const requestId = res.locals.requestId as string;
    const parsed = listQuerySchema.safeParse(req.query);
    const q = parsed.success ? parsed.data : { include_sections: false as boolean };
    const sources = await knowledge.listSources(auth, {
      query: q.query,
      docType: q.doc_type,
      includeSections: q.include_sections ?? false,
    });
    await audit.log({
      requestId,
      channel: 'api',
      tool: 'list_sources',
      teamId: auth.teamId,
      principalType: auth.principal.type,
      principalRef: auth.principal.id,
      query: q.query ?? null,
      outcome: 'listed',
      resultCount: sources.length,
    });
    res.json({ request_id: requestId, sources });
  });

  router.get('/sections/:sectionId', requireAuth, async (req, res) => {
    const auth = res.locals.auth!;
    const requestId = res.locals.requestId as string;
    const sectionId = typeof req.params.sectionId === 'string' ? req.params.sectionId : '';
    const parsed = sectionQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(404).json({
        error: { code: 'not_found', message: NOT_FOUND_MESSAGE },
        request_id: requestId,
      });
      return;
    }

    const detail = await knowledge.getSection(auth, parsed.data.document_id, sectionId);
    if (!detail) {
      await audit.log({
        requestId,
        channel: 'api',
        tool: 'get_section',
        teamId: auth.teamId,
        principalType: auth.principal.type,
        principalRef: auth.principal.id,
        query: `${parsed.data.document_id}:${sectionId}`,
        outcome: 'not_found',
      });
      res.status(404).json({
        error: { code: 'not_found', message: NOT_FOUND_MESSAGE },
        request_id: requestId,
      });
      return;
    }

    await audit.log({
      requestId,
      channel: 'api',
      tool: 'get_section',
      teamId: auth.teamId,
      principalType: auth.principal.type,
      principalRef: auth.principal.id,
      query: `${parsed.data.document_id}:${sectionId}`,
      outcome: 'results',
      resultCount: 1,
    });
    res.json({ request_id: requestId, ...detail });
  });

  return router;
}