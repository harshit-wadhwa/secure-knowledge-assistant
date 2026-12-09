import type { AskResponse } from '@ska/contracts';
import { AskRequestSchema } from '@ska/contracts';
import { NextResponse } from 'next/server';
import { upstreamFetch } from '../../../lib/server-api';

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

  const parsed = AskRequestSchema.safeParse(body);
  if (!parsed.success) {
    const hasTeam = typeof body === 'object' && body !== null && 'team' in body;
    return NextResponse.json(
      {
        error: {
          code: 'invalid_request',
          message: hasTeam ? 'Unknown field: team' : 'Invalid request body',
        },
        request_id: '',
      },
      { status: 400 },
    );
  }

  const result = await upstreamFetch<AskResponse>('/ask', {
    method: 'POST',
    body: JSON.stringify(parsed.data),
  });
  if (!result.ok) {
    return NextResponse.json(result.error, { status: result.status });
  }
  return NextResponse.json(result.data);
}