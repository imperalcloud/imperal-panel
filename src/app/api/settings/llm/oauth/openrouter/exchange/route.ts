import { NextRequest, NextResponse } from 'next/server';
import { proxyByollmGateway, resolveActingUser } from '@/lib/byollm-proxy';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await resolveActingUser();
  if (auth.error) return auth.error;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const code = typeof body?.code === 'string' ? body.code.trim() : '';
  const state = typeof body?.state === 'string' ? body.state.trim() : '';
  if (!code || !state) {
    return NextResponse.json({ error: 'Missing OAuth code or state' }, { status: 400 });
  }

  return proxyByollmGateway('/v1/me/llm/oauth/openrouter/exchange', auth.userId, {
    method: 'POST',
    body: JSON.stringify({ code, state }),
    signal: AbortSignal.timeout(25000),
  });
}
