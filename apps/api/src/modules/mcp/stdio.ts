import '../../config/loadDotenv.js';
import { randomUUID } from 'node:crypto';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { loadConfig } from '../../config/env.js';
import { getPool } from '../../db/pool.js';
import type { AuthContext } from '../auth/authContext.js';
import { verifyApiKey } from '../auth/keys.service.js';
import { createMcpServer } from './createMcpServer.js';

async function main(): Promise<void> {
  const config = loadConfig();
  const pool = getPool(config);
  const rawKey = process.env.SKA_API_KEY?.trim();
  if (!rawKey) {
    console.error('SKA_API_KEY is required for MCP stdio transport');
    process.exit(1);
  }

  const initial = await verifyApiKey(pool, config, rawKey);
  if (!initial) {
    console.error('SKA_API_KEY is invalid or revoked');
    process.exit(1);
  }

  const authResolver = async (): Promise<AuthContext | null> => {
    const record = await verifyApiKey(pool, config, rawKey);
    if (!record) return null;
    return {
      requestId: `mcp_${randomUUID()}`,
      principal: { type: 'api_key', id: record.id },
      teamId: record.teamId,
      teamSlug: record.teamSlug,
    };
  };

  const server = createMcpServer(authResolver, config, pool);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('secure-knowledge-assistant MCP stdio ready');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});