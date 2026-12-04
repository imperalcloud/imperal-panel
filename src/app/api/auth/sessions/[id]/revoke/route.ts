import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { id } = await params;
  const res = await gwFetch(
    `/v1/auth/sessions/${encodeURIComponent(id)}/revoke`,
    { method: 'POST' },
    session.imperal_id,
  );
  if (!res.ok) {
    return NextResponse.json(
      { error: 'could not revoke session' },
      { status: res.status === 404 ? 404 : 502 },
    );
  }
  return NextResponse.json({ status: 'revoked' });
}
