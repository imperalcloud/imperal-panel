import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from '@/lib/endpoints';

const AUTH_GW_TOKEN =
  process.env.AUTH_GATEWAY_SERVICE_TOKEN || process.env.IMPERAL_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

/**
 * Read-only proxy for the Agents Room snapshot (agent snapshot `agents` section).
 * Returns 503 with `{ unavailable: true }` while the gateway endpoint is not
 * yet deployed so the client can fall back cleanly to preview data without
 * pretending mock data came from production.
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const userId = session.imperal_id || session.uid;
  const endpoint = `${gatewayUrl()}/v1/internal/agents/${encodeURIComponent(userId)}`;

  try {
    const res = await fetch(endpoint, {
      headers: {
        'X-Service-Token': AUTH_GW_TOKEN,
      },
      cache: 'no-store',
    });

    if (res.ok) {
      const data = await res.json();
      return NextResponse.json(data);
    }

    if (res.status === 404 || res.status === 501) {
      return NextResponse.json(
        { unavailable: true, reason: 'endpoint_not_ready', status: res.status },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { error: 'Gateway error', status: res.status },
      { status: res.status >= 500 ? 502 : res.status }
    );
  } catch (err) {
    console.error('[api/agents] fetch failed:', err);
    return NextResponse.json(
      { unavailable: true, reason: 'gateway_unreachable' },
      { status: 503 }
    );
  }
}
