import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';
import { sanitizeConversation } from '@/app/(app)/workspace/conversations/sanitize-thread';

// GET/POST /api/conversations — the Conversations Room, proxied to the gateway.
//
// Uses the 3-arg gwFetch because it forwards X-Acting-User; gwGet/gwPost do
// NOT, and the gateway refuses a service-token call carrying no acting user
// (403) rather than guessing whose history was meant. That refusal IS the
// isolation working, so the acting id is read from the SESSION here and
// never from anything the browser could set.

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const acting = session.imperal_id || session.user_id;

  const includeArchived = req.nextUrl.searchParams.get('include_archived') === 'true';
  // Every thread is listed, never the newest few: the gateway's ceiling (200) is above the
  // most any user holds (125 threads, measured 2026-10-23), so nothing the user owns is hidden.
  const limit = req.nextUrl.searchParams.get('limit') || '200';
  const qs = `?limit=${encodeURIComponent(limit)}&include_archived=${includeArchived}`;

  const res = await gwFetch(`/v1/conversations${qs}`, { method: 'GET' }, acting);
  const data = await res.json();
  if (res.ok && data && Array.isArray(data.conversations)) {
    data.conversations = data.conversations.map(sanitizeConversation);
  }
  return NextResponse.json(data, { status: res.status });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const acting = session.imperal_id || session.user_id;

  // A title is optional — the room names threads itself once there is an
  // exchange worth naming. An empty or absent body is the normal case.
  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const res = await gwFetch(
    '/v1/conversations',
    { method: 'POST', body: JSON.stringify(body ?? {}) },
    acting,
  );
  return NextResponse.json(await res.json(), { status: res.status });
}
