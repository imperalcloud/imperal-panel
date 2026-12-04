import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { fetchReviews } from '@/lib/marketplace';
import { gatewayUrl } from "@/lib/endpoints";

const SVC = process.env.IMPERAL_SERVICE_TOKEN || process.env.AUTH_SERVICE_TOKEN || '';

export async function GET(req: NextRequest, { params }: { params: Promise<{ appId: string }> }) {
  const { appId } = await params;
  const sp = req.nextUrl.searchParams;
  const session = await getSession();
  const data = await fetchReviews(
    appId,
    sp.get('sort') || 'helpful',
    parseInt(sp.get('page') || '1'),
    session?.imperal_id,
  );
  return NextResponse.json(data);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ appId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { appId } = await params;
  const body = await req.json();
  const res = await fetch(`${gatewayUrl()}/v1/marketplace/apps/${appId}/reviews?user_id=${session.imperal_id}`, {
    method: 'POST',
    headers: { 'X-Service-Token': SVC, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, user_id: session.imperal_id }),
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
