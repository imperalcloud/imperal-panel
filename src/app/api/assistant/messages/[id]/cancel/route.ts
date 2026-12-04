import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';
import { actingId } from '@/lib/chat-turn';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id: asstId } = await params;
  const userId = actingId(session);

  // FLAG-1: the auth-gateway's advisory stop endpoint (app/chat/router.py
  // POST /v1/chat/stop) checks the caller owns the turn (turn-owner note) and
  // sets the short-TTL cancel flag the running turn polls. gwFetch attaches
  // the panel's service-token + X-Acting-User(userId) header pair.
  try {
    const res = await gwFetch(
      '/v1/chat/stop',
      { method: 'POST', body: JSON.stringify({ assistant_message_id: asstId }) },
      userId,
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return NextResponse.json(err, { status: res.status });
    }
    const data = await res.json().catch(() => ({ status: 'cancelling' }));
    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
