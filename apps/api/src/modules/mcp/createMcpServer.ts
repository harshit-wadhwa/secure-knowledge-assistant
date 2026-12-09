import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import type pg from 'pg';
import type { AppConfig } from '../../config/env.js';
import { AuditService } from '../audit/audit.service.js';
import type { AuthContext } from '../auth/authContext.js';
import { getKnowledgeService } from '../knowledge/knowledge.service.js';
import { mcpNotFound, mcpUnauthorized } from './mcpErrors.js';
import { mapSearchHit, mapSectionDetail, mapSource } from './serialize.js';

export type AuthResolver = () => Promise<AuthContext | null>;

const searchSchema = {
  query: z.string().trim().min(1).max(1000),
  top_k: z.number().int().min(1).max(10).optional(),
};

const sectionSchema = {
  document_id: z.string().uuid(),
  section_id: z.string().uuid(),
};

const listSchema = {
  query: z.string().max(200).optional(),
  doc_type: z.string().max(64).optional(),
  include_sections: z.boolean().optional(),
};

const uuidOnly = z.string().uuid();

function isToolError(result: AuthContext | CallToolResult): result is CallToolResult {
  return 'isError' in result && result.isError === true;
}

export function createMcpServer(
  authResolver: AuthResolver,
  config: AppConfig,
  pool: pg.Pool,
): McpServer {
  const server = new McpServer({
    name: 'secure-knowledge-assistant',
    version: '0.1.0',
  });
  const knowledge = getKnowledgeService(config);
  const audit = new AuditService(pool);

  const requireAuth = async (): Promise<AuthContext | CallToolResult> => {
    const auth = await authResolver();
    if (!auth) return mcpUnauthorized();
    return auth;
  };

  server.tool(
    'search_knowledge',
    'Search team-authorized knowledge chunks with citations metadata.',
    searchSchema,
    async (args): Promise<CallToolResult> => {
      const authOrError = await requireAuth();
      if (isToolError(authOrError)) return authOrError;
      const auth = authOrError as AuthContext;
      const started = Date.now();

      const hits = await knowledge.search(auth, args.query, args.top_k);
      const results = hits.map(mapSearchHit);
      const text =
        results.length > 0 ? `Found ${results.length} result(s).` : 'No relevant results found.';

      await audit.log({
        requestId: auth.requestId,
        channel: 'mcp',
        tool: 'search_knowledge',
        teamId: auth.teamId,
        principalType: auth.principal.type,
        principalRef: auth.principal.id,
        query: args.query,
        outcome: results.length ? 'results' : 'no_results',
        resultCount: results.length,
        latencyMs: Date.now() - started,
      });

      return {
        content: [{ type: 'text', text }],
        structuredContent: { results },
      };
    },
  );

  server.tool(
    'get_document_section',
    'Fetch full text for an authorized document section.',
    sectionSchema,
    async (args): Promise<CallToolResult> => {
      const authOrError = await requireAuth();
      if (isToolError(authOrError)) return authOrError;
      const auth = authOrError as AuthContext;

      if (
        !uuidOnly.safeParse(args.document_id).success ||
        !uuidOnly.safeParse(args.section_id).success
      ) {
        await audit.log({
          requestId: auth.requestId,
          channel: 'mcp',
          tool: 'get_document_section',
          teamId: auth.teamId,
          principalType: auth.principal.type,
          principalRef: auth.principal.id,
          query: `${args.document_id}:${args.section_id}`,
          outcome: 'not_found',
        });
        return mcpNotFound();
      }

      const detail = await knowledge.getSection(auth, args.document_id, args.section_id);
      if (!detail) {
        await audit.log({
          requestId: auth.requestId,
          channel: 'mcp',
          tool: 'get_document_section',
          teamId: auth.teamId,
          principalType: auth.principal.type,
          principalRef: auth.principal.id,
          query: `${args.document_id}:${args.section_id}`,
          outcome: 'not_found',
        });
        return mcpNotFound();
      }

      const payload = mapSectionDetail(detail);
      await audit.log({
        requestId: auth.requestId,
        channel: 'mcp',
        tool: 'get_document_section',
        teamId: auth.teamId,
        principalType: auth.principal.type,
        principalRef: auth.principal.id,
        query: `${args.document_id}:${args.section_id}`,
        outcome: 'results',
        resultCount: 1,
      });

      return {
        content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
        structuredContent: payload,
      };
    },
  );

  server.tool(
    'list_sources',
    'List authorized document sources for the caller team.',
    listSchema,
    async (args): Promise<CallToolResult> => {
      const authOrError = await requireAuth();
      if (isToolError(authOrError)) return authOrError;
      const auth = authOrError as AuthContext;

      const sources = await knowledge.listSources(auth, {
        query: args.query,
        docType: args.doc_type,
        includeSections: args.include_sections ?? false,
      });
      const mapped = sources.map(mapSource);

      await audit.log({
        requestId: auth.requestId,
        channel: 'mcp',
        tool: 'list_sources',
        teamId: auth.teamId,
        principalType: auth.principal.type,
        principalRef: auth.principal.id,
        query: args.query ?? null,
        outcome: 'listed',
        resultCount: mapped.length,
      });

      return {
        content: [
          {
            type: 'text',
            text: mapped.length ? `Listed ${mapped.length} source(s).` : 'No sources found.',
          },
        ],
        structuredContent: { sources: mapped },
      };
    },
  );

  return server;
}