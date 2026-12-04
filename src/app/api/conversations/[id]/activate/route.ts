import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

// POST /api/conversations/[id]/activate — continue an older thread.
//
// This is the one route with consequences beyond the room: the gateway
// archives whatever is currently live, then loads this thread into the
// shared live record. Because every surface reads that same record,
// walking back into a thread here means Telegram and the phone are in that
// thread too. One conversation, not one per device.

export const dynamic = 'force-dynamic';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const acting = session.imperal_id || session.user_id;

  const { id } = await params;
  const res = await gwFetch(
    `/v1/conversations/${encodeURIComponent(id)}/activate`,
    { method: 'POST' },
    acting,
  );
  return NextResponse.json(await res.json(), { status: res.status });
}
