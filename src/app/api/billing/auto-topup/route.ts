import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import { gatewayUrl } from "@/lib/endpoints";

const SVC = process.env.IMPERAL_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json(null, { status: 401 });

  const userId = (await getImperalId(session)) || session.uid;

  const res = await fetch(`${gatewayUrl()}/v1/billing/auto-topup?user_id=${userId}`, {
    headers: { 'X-Service-Token': SVC },
    cache: 'no-store',
  });
  return NextResponse.json(await res.json(), { status: res.status });
}

export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json(null, { status: 401 });

  const userId = (await getImperalId(session)) || session.uid;
  const body = await req.json();

  const res = await fetch(`${gatewayUrl()}/v1/billing/auto-topup`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Service-Token': SVC,
    },
    body: JSON.stringify({ ...body, user_id: userId }),
  });
  return NextResponse.json(await res.json(), { status: res.status });
}
