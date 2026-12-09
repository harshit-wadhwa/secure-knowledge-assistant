import type pg from 'pg';
import { SignJWT } from 'jose';
import type { AppConfig } from '../../config/env.js';
import { verifyPassword } from './password.js';

export async function loginUser(
  pool: pg.Pool,
  config: AppConfig,
  email: string,
  password: string,
): Promise<{ accessToken: string; expiresIn: number } | null> {
  const { rows } = await pool.query<{
    id: string;
    password_hash: string;
    is_active: boolean;
  }>(`SELECT id, password_hash, is_active FROM users WHERE email = $1`, [email.toLowerCase()]);
  const user = rows[0];
  if (!user || !user.is_active) return null;
  if (!verifyPassword(password, user.password_hash)) return null;

  const expiresIn = config.JWT_TTL_SECONDS;
  const secret = new TextEncoder().encode(config.JWT_SECRET);
  const accessToken = await new SignJWT({})
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuer(config.JWT_ISSUER)
    .setAudience(config.JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${expiresIn}s`)
    .sign(secret);

  return { accessToken, expiresIn };
}