import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import { gatewayUrl } from "@/lib/endpoints";

const SVC = process.env.IMPERAL_SERVICE_TOKEN || '';

/**
 * POST /api/extensions/[extId]/call
 * 
 * Direct function call, used by ui.Call() actions from Declarative UI.
 * Executes @chat.function without going through chat.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ extId: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { extId } = await params;
  if (extId === 'admin' && session.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  const userId = (await getImperalId(session)) || session.uid;
  const body = await request.json();
  const { function: fnName, params: fnParams = {} } = body;

  if (!fnName) {
    return NextResponse.json({ error: 'function is required' }, { status: 400 });
  }

  try {
    // Route through Auth Gateway to Platform Worker
    const res = await fetch(`${gatewayUrl()}/v1/extensions/${extId}/call`, {
      method: 'POST',
      headers: {
        'X-Service-Token': SVC,
        // AA-FU-7: canonical acting-user attribution for service-token calls
        // (the gateway warned on every file-reader /call falling back to body).
        'X-Acting-User': userId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        user_id: userId,
        tenant_id: session.tenant_id || 'default',
        function: fnName,
        params: fnParams,
      }),
    });

    if (res.status === 402) {
      // Honest 402s: the gateway's FastAPI HTTPException(detail=...) shape is
      // either a bare string (today's ONLY live case, the entitlement gate
      // hardcodes error="subscription_required") or a dict {error, message, ...}
      // (the convention used elsewhere in the gateway, e.g. coding_requires_paid_plan /
      // action_limit_reached). Only a genuine subscription_required verdict
      // should bounce the user to billing, any other reason (or a body we
      // can't parse, conservative default) must surface the real detail
      // instead of a misleading billing redirect.
      let parsed: any = null;
      try { parsed = await res.json(); } catch { parsed = null; }
      const detail = parsed?.detail;
      const code: string | undefined =
        typeof detail === 'string' ? detail
        : (detail && typeof detail === 'object' ? (detail.error || detail.code) : undefined);

      if (!code || code === 'subscription_required') {
        return NextResponse.json(
          { status: 'error', subscriptionRequired: true, redirectUrl: '/ext/billing',
            error: 'subscription_required' },
          { status: 402 },
        );
      }

      const message: string =
        (detail && typeof detail === 'object' && typeof detail.message === 'string')
          ? detail.message
          : code;
      return NextResponse.json(
        { status: 'error', error: code, message },
        { status: 402 },
      );
    }

    if (!res.ok) {
      const text = await res.text();
      return NextResponse.json(
        { status: 'error', error: `Gateway error: ${res.status}`, detail: text },
        { status: res.status },
      );
    }

    const result = await res.json();
    return NextResponse.json(result);
  } catch (err) {
    console.error(`[ext-call] ${extId}.${fnName} failed:`, err);
    return NextResponse.json(
      { status: 'error', error: 'Internal error', detail: String(err) },
      { status: 500 },
    );
  }
}
