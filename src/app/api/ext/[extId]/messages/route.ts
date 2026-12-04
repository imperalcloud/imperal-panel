import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { NO_CACHE_HEADERS, actingId, readChatView, sendChatTurn } from '@/lib/chat-turn';

// Per-extension chat (Sessions API Phase 4): the app-tagged part of the user's
// active conversation. The send stamps `ext_id` on the turn; the backend stamps
// it on the reply; the gateway's per-app view filters by it.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest, { params }: { params: Promise<{ extId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_CACHE_HEADERS });
  const { extId } = await params;
  if (extId === 'admin' && session.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403, headers: NO_CACHE_HEADERS });
  }
  const body = await req.json();
  return sendChatTurn(session, body.content, body.context || {}, extId);
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ extId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_CACHE_HEADERS });
  const { extId } = await params;
  const userId = actingId(session);
  return readChatView(`/v1/apps/${encodeURIComponent(extId)}/sessions/${encodeURIComponent(userId)}/messages`,
                      userId, (b) => (Array.isArray(b) ? b : []));
}
