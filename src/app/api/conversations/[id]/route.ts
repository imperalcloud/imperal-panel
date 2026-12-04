import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

// PATCH/DELETE /api/conversations/[id] — rename, pin, archive, or delete one
// thread. Same canon as the collection route: 3-arg gwFetch so the gateway
// receives X-Acting-User, and the acting id comes from the session only.
//
// The id is NOT validated here beyond being passed through encoded: the
// gateway rejects any id it did not mint, and duplicating that rule in the
// panel would mean two places to keep in agreement.

export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const acting = session.imperal_id || session.user_id;

  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const res = await gwFetch(
    `/v1/conversations/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(body ?? {}) },
    acting,
  );
  return NextResponse.json(await res.json(), { status: res.status });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const acting = session.imperal_id || session.user_id;

  const { id } = await params;
  const res = await gwFetch(
    `/v1/conversations/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    acting,
  );
  return NextResponse.json(await res.json(), { status: res.status });
}
