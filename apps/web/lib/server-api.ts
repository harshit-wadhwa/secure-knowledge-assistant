import type { ApiErrorBody } from '@ska/contracts';
import { getApiInternalUrl } from './config';
import { getSessionToken } from './session';

export type UpstreamResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: ApiErrorBody };

export async function upstreamFetch<T>(
  path: string,
  init: RequestInit & { token?: string | null } = {},
): Promise<UpstreamResult<T>> {
  const token = init.token === undefined ? await getSessionToken() : init.token;
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${getApiInternalUrl()}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });

  const text = await res.text();
  let json: unknown = {};
  if (text) {
    try {
      json = JSON.parse(text) as unknown;
    } catch {
      json = { error: { code: 'internal_error', message: 'Invalid upstream response' }, request_id: '' };
    }
  }

  if (!res.ok) {
    return { ok: false, status: res.status, error: json as ApiErrorBody };
  }
  return { ok: true, status: res.status, data: json as T };
}