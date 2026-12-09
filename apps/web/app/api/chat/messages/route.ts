import type { ChatHistoryResponse } from '@ska/contracts';
import { NextResponse } from 'next/server';
import { upstreamFetch } from '../../../../lib/server-api';

export async function GET(): Promise<NextResponse> {
  const result = await upstreamFetch<ChatHistoryResponse>('/conversations/latest/messages');
  if (!result.ok) {
    return NextResponse.json(result.error, { status: result.status });
  }
  return NextResponse.json(result.data);
}