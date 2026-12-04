import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import { gatewayUrl } from "@/lib/endpoints";

const SVC = process.env.IMPERAL_SERVICE_TOKEN || '';

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json(null, { status: 401 });
  const { id } = await params;

  const userId = (await getImperalId(session)) || session.uid;

  const res = await fetch(`${gatewayUrl()}/v1/billing/payment-methods/${id}?user_id=${userId}`, {
    method: 'DELETE',
    headers: { 'X-Service-Token': SVC },
  });
  return NextResponse.json(await res.json(), { status: res.status });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json(null, { status: 401 });
  const { id } = await params;

  const userId = (await getImperalId(session)) || session.uid;

  const res = await fetch(`${gatewayUrl()}/v1/billing/payment-methods/${id}/default?user_id=${userId}`, {
    method: 'PUT',
    headers: { 'X-Service-Token': SVC },
  });
  return NextResponse.json(await res.json(), { status: res.status });
}
