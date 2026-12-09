import { NextResponse } from 'next/server';
import type { SectionDetail } from '../../../../lib/api-types';
import { upstreamFetch } from '../../../../lib/server-api';

export async function GET(
  request: Request,
  context: { params: Promise<{ sectionId: string }> },
): Promise<NextResponse> {
  const { sectionId } = await context.params;
  const url = new URL(request.url);
  const documentId = url.searchParams.get('document_id');
  if (!documentId) {
    return NextResponse.json(
      { error: { code: 'not_found', message: 'Not found.' }, request_id: '' },
      { status: 404 },
    );
  }

  const result = await upstreamFetch<SectionDetail>(
    `/sections/${encodeURIComponent(sectionId)}?document_id=${encodeURIComponent(documentId)}`,
  );
  if (!result.ok) {
    return NextResponse.json(result.error, { status: result.status });
  }
  return NextResponse.json(result.data);
}