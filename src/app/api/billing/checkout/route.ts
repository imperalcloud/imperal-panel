import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import { gatewayUrl } from "@/lib/endpoints";

const SVC = process.env.IMPERAL_SERVICE_TOKEN || '';

// First-subscription checkout: create the first-period PaymentIntent for a
// paid plan (gateway /v1/billing/checkout). Mirrors the topup proxy, the
// gateway authenticates via service token + acting user id.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const userId = (await getImperalId(session)) || session.uid;
  const body = await req.json();

  try {
    const res = await fetch(`${gatewayUrl()}/v1/billing/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Service-Token': SVC,
        'X-Acting-User': userId,
      },
      body: JSON.stringify({ ...body, user_id: userId }),
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
