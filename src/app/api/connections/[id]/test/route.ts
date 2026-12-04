import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

// POST /api/connections/[id]/test, proxy to the gateway Connections REST API.

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const acting = session.imperal_id || session.user_id;

  const { id } = await params;
  const res = await gwFetch(`/v1/connections/${encodeURIComponent(id)}/test`, { method: 'POST' }, acting);
  return NextResponse.json(await res.json(), { status: res.status });
}
