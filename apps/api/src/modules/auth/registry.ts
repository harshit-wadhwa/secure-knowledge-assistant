import type { IncomingHttpHeaders } from 'node:http';
import type pg from 'pg';
import type { AppConfig } from '../../config/env.js';
import { ApiKeyAuthenticator } from './apiKey.authenticator.js';
import type { Authenticator } from './authenticator.js';
import type { AuthContext } from './authContext.js';
import { JwtAuthenticator } from './jwt.authenticator.js';

export class AuthRegistry {
  private readonly authenticators: Authenticator[];

  constructor(pool: pg.Pool, config: AppConfig) {
    const enabled = new Set(config.AUTH_METHODS);
    const all: Authenticator[] = [];
    if (enabled.has('api_key')) {
      all.push(new ApiKeyAuthenticator(pool, config));
    }
    if (enabled.has('jwt')) {
      all.push(new JwtAuthenticator(pool, config));
    }
    this.authenticators = all;
  }

  async authenticate(headers: IncomingHttpHeaders, requestId: string): Promise<AuthContext | null> {
    for (const auth of this.authenticators) {
      if (!auth.canHandle(headers)) continue;
      const ctx = await auth.authenticate(headers, requestId);
      if (ctx) return ctx;
      return null;
    }
    return null;
  }
}