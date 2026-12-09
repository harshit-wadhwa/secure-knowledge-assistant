import { NextResponse } from 'next/server';
import { upstreamFetch } from '../../../../lib/server-api';

type MeResponse = {
  request_id: string;
  team: { slug: string; name: string };
  role: string;
};

export async function GET(): Promise<NextResponse> {
  const result = await upstreamFetch<MeResponse>('/me');
  if (!result.ok) {
    return NextResponse.json(result.error, { status: result.status });
  }
  return NextResponse.json(result.data);
}