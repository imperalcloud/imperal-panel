import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

// GET /api/conversations/[id]/messages — read one thread.
//
// Paged from the END backwards via ?before_seq=, because that is how a
// conversation is actually read: you open it at the latest exchange and
// scroll up. Loading a long thread from the top would make the interesting
// part the last thing to arrive.

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const acting = session.imperal_id || session.user_id;

  const { id } = await params;
  const limit = req.nextUrl.searchParams.get('limit') || '100';
  const beforeSeq = req.nextUrl.searchParams.get('before_seq') || '';

  let qs = `?limit=${encodeURIComponent(limit)}`;
  if (beforeSeq) qs += `&before_seq=${encodeURIComponent(beforeSeq)}`;

  const res = await gwFetch(
    `/v1/conversations/${encodeURIComponent(id)}/messages${qs}`,
    { method: 'GET' },
    acting,
  );
  return NextResponse.json(await res.json(), { status: res.status });
}
