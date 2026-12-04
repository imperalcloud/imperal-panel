import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const SVC_TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || '';

/**
 * Anticipatory Context Warming: Focus ingestion endpoint (context-warming contract).
 * Called when the user navigates to a workspace or application module.
 * Forwards focus to Auth Gateway to pre-warm live data in memory/Redis.
 */
export async function POST(req: Request) {
  const session = await getSession();
  const userId = session?.imperal_id || session?.user_id;
  if (!userId) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const workspace = body.workspace || 'general';

    const resp = await fetch(`${gatewayUrl()}/v1/internal/contracts/focus`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Service-Token': SVC_TOKEN,
      },
      body: JSON.stringify({
        user_id: userId,
        workspace,
      }),
      signal: AbortSignal.timeout(3000),
    });

    if (!resp.ok) {
      return NextResponse.json({ ok: false, status: resp.status }, { status: resp.status });
    }

    const data = await resp.json();
    return NextResponse.json({ ok: true, warmed: data });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String(err) }, { status: 500 });
  }
}
