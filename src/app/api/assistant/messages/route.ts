import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { NO_CACHE_HEADERS, actingId, readChatView, sendChatTurn } from '@/lib/chat-turn';

// A cached read would hold the stale 'processing' placeholder.
export const dynamic = 'force-dynamic';
export const revalidate = 0;

// The hub chat: the user's active conversation (Tenant Vault, via the gateway).
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_CACHE_HEADERS });
  const body = await req.json();
  return sendChatTurn(session, body.content, body.context || {});
}

export async function GET(_req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_CACHE_HEADERS });
  // The hub window shows the per-app turns too (include_apps), newest 200.
  return readChatView('/v1/chat/messages?include_apps=true&limit=200', actingId(session),
                      (b) => (Array.isArray(b?.messages) ? b.messages : []));
}
