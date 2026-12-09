import type { IncomingHttpHeaders } from 'node:http';
import type pg from 'pg';
import type { AppConfig } from '../../config/env.js';
import type { Authenticator } from './authenticator.js';
import type { AuthContext } from './authContext.js';
import { verifyApiKey } from './keys.service.js';

export class ApiKeyAuthenticator implements Authenticator {
  readonly name = 'api_key';

  constructor(
    private readonly pool: pg.Pool,
    private readonly config: AppConfig,
  ) {}

  canHandle(headers: IncomingHttpHeaders): boolean {
    const raw = headers['x-api-key'];
    return typeof raw === 'string' && raw.trim().length > 0;
  }

  async authenticate(headers: IncomingHttpHeaders, requestId: string): Promise<AuthContext | null> {
    const raw = headers['x-api-key'];
    if (typeof raw !== 'string') return null;
    const record = await verifyApiKey(this.pool, this.config, raw);
    if (!record) return null;
    return {
      requestId,
      principal: { type: 'api_key', id: record.id },
      teamId: record.teamId,
      teamSlug: record.teamSlug,
    };
  }
}