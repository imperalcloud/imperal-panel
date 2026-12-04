import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const SVC = process.env.IMPERAL_SERVICE_TOKEN || process.env.AUTH_SERVICE_TOKEN || '';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ reviewId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { reviewId } = await params;
  const body = await req.json();
  const res = await fetch(`${gatewayUrl()}/v1/marketplace/reviews/${reviewId}?user_id=${session.imperal_id}`, {
    method: 'PUT',
    headers: { 'X-Service-Token': SVC, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, user_id: session.imperal_id }),
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ reviewId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { reviewId } = await params;
  const res = await fetch(`${gatewayUrl()}/v1/marketplace/reviews/${reviewId}?user_id=${session.imperal_id}`, {
    method: 'DELETE',
    headers: { 'X-Service-Token': SVC, 'Content-Type': 'application/json' },
    body: JSON.stringify({ user_id: session.imperal_id }),
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
