import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

// POST /api/conversations/[id]/steer — inject an instruction directly into the terminal coding session.
// Surface isolation invariant: sends instruction without mutating Hub active context.

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const acting = session.imperal_id || session.user_id;

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const { id } = await params;
  const res = await gwFetch(
    `/v1/conversations/${encodeURIComponent(id)}/steer`,
    {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
      headers: { 'Content-Type': 'application/json' },
    },
    acting,
  );
  return NextResponse.json(await res.json(), { status: res.status });
}
