import { NextResponse } from 'next/server';
import type { SourceRow } from '../../../lib/api-types';
import { upstreamFetch } from '../../../lib/server-api';

type SourcesResponse = {
  request_id: string;
  sources: SourceRow[];
};

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const qs = url.searchParams.toString();
  const path = qs ? `/sources?${qs}` : '/sources';
  const result = await upstreamFetch<SourcesResponse>(path);
  if (!result.ok) {
    return NextResponse.json(result.error, { status: result.status });
  }
  return NextResponse.json(result.data);
}