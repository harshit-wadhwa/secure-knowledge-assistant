import { NextResponse } from 'next/server';
import { clearSessionToken } from '../../../../lib/session';

export async function POST(): Promise<NextResponse> {
  await clearSessionToken();
  return NextResponse.json({ ok: true });
}