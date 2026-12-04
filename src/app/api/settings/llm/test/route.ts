import { NextRequest, NextResponse } from 'next/server';
import { proxyByollmGateway, resolveActingUser } from '@/lib/byollm-proxy';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await resolveActingUser();
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Expected JSON object payload' }, { status: 400 });
  }

  return proxyByollmGateway('/v1/me/llm/test', auth.userId, {
    method: 'POST',
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
}
