import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

// GET/POST /api/connections, proxy to the gateway Connections REST API.
// Uses the 3-arg gwFetch (forwards X-Acting-User); gwGet/gwPost do NOT.

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const acting = session.imperal_id || session.user_id;

  const res = await gwFetch('/v1/connections', { method: 'GET' }, acting);
  return NextResponse.json(await res.json(), { status: res.status });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const acting = session.imperal_id || session.user_id;

  const body = await req.json();
  const res = await gwFetch('/v1/connections', {
    method: 'POST',
    body: JSON.stringify(body),
  }, acting);
  return NextResponse.json(await res.json(), { status: res.status });
}
