import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import { gatewayUrl } from "@/lib/endpoints";

const SVC = process.env.IMPERAL_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

/**
 * POST /api/extensions/[extId]/batch
 * 
 * Batch multiple panel/function calls into one HTTP round-trip.
 * Used by usePanelDiscovery to fetch left+right panels simultaneously.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ extId: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json([], { status: 401 });

  const { extId } = await params;
  if (extId === 'admin' && session.role !== 'admin') {
    return NextResponse.json([], { status: 403 });
  }
  const userId = (await getImperalId(session)) || session.uid;
  const body = await request.json();
  const { calls = [] } = body;

  if (!Array.isArray(calls) || calls.length === 0) {
    return NextResponse.json([], { status: 400 });
  }

  try {
    const res = await fetch(`${gatewayUrl()}/v1/extensions/${extId}/batch`, {
      method: 'POST',
      // AA-FU-7: canonical acting-user attribution for service-token calls.
      headers: { 'X-Service-Token': SVC, 'X-Acting-User': userId, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: userId,
        tenant_id: session.tenant_id || 'default',
        calls,
      }),
    });

    if (!res.ok) return NextResponse.json([], { status: res.status });
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json([], { status: 500 });
  }
}
