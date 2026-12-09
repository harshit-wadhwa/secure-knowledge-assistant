import type { IncomingHttpHeaders } from 'node:http';
import type pg from 'pg';
import { jwtVerify } from 'jose';
import type { AppConfig } from '../../config/env.js';
import type { Authenticator } from './authenticator.js';
import type { AuthContext } from './authContext.js';

export class JwtAuthenticator implements Authenticator {
  readonly name = 'jwt';

  constructor(
    private readonly pool: pg.Pool,
    private readonly config: AppConfig,
  ) {}

  canHandle(headers: IncomingHttpHeaders): boolean {
    const auth = headers.authorization;
    return typeof auth === 'string' && auth.toLowerCase().startsWith('bearer ');
  }

  async authenticate(headers: IncomingHttpHeaders, requestId: string): Promise<AuthContext | null> {
    const auth = headers.authorization;
    if (typeof auth !== 'string') return null;
    const token = auth.slice(7).trim();
    if (!token) return null;

    const secret = new TextEncoder().encode(this.config.JWT_SECRET);
    let sub: string | undefined;
    try {
      const { payload, protectedHeader } = await jwtVerify(token, secret, {
        issuer: this.config.JWT_ISSUER,
        audience: this.config.JWT_AUDIENCE,
        algorithms: ['HS256'],
        clockTolerance: 5,
      });
      if (protectedHeader.alg !== 'HS256') return null;
      if (typeof payload.sub !== 'string') return null;
      sub = payload.sub;
    } catch {
      return null;
    }

    const { rows } = await poolQueryUser(this.pool, sub);
    const user = rows[0];
    if (!user || !user.is_active) return null;

    return {
      requestId,
      principal: { type: 'jwt', id: user.id },
      teamId: user.team_id,
      teamSlug: user.team_slug,
      role: user.role,
    };
  }
}

async function poolQueryUser(pool: pg.Pool, userId: string) {
  return pool.query<{
    id: string;
    team_id: string;
    team_slug: string;
    role: 'member' | 'admin';
    is_active: boolean;
  }>(
    `SELECT u.id, u.team_id, t.slug AS team_slug, u.role, u.is_active
     FROM users u
     JOIN teams t ON t.id = u.team_id
     WHERE u.id = $1::uuid`,
    [userId],
  );
}