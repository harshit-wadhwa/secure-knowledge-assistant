import { NextResponse } from 'next/server';
import { getApiInternalUrl } from '../../../../lib/config';
import { setSessionToken } from '../../../../lib/session';

type LoginResponse = {
  access_token: string;
  expires_in: number;
  request_id: string;
};

export async function POST(request: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'invalid_request', message: 'Invalid request body' }, request_id: '' },
      { status: 400 },
    );
  }

  const email = typeof body === 'object' && body && 'email' in body ? String((body as { email: unknown }).email) : '';
  const password =
    typeof body === 'object' && body && 'password' in body ? String((body as { password: unknown }).password) : '';

  if (!email || !password) {
    return NextResponse.json(
      { error: { code: 'invalid_request', message: 'Invalid request body' }, request_id: '' },
      { status: 400 },
    );
  }

  const res = await fetch(`${getApiInternalUrl()}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
    cache: 'no-store',
  });

  const data = (await res.json()) as LoginResponse & { error?: { code: string; message: string }; request_id?: string };
  if (!res.ok) {
    return NextResponse.json(
      {
        error: data.error ?? { code: 'unauthorized', message: 'Invalid email or password.' },
        request_id: data.request_id ?? '',
      },
      { status: res.status },
    );
  }

  await setSessionToken(data.access_token, { maxAgeSeconds: data.expires_in });
  return NextResponse.json({ ok: true, request_id: data.request_id });
}