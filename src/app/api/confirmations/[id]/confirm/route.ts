import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

export const dynamic = 'force-dynamic';

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const acting = session.imperal_id || session.user_id;

  const res = await gwFetch(
    `/v1/confirmations/${id}/confirm`,
    { method: 'POST' },
    acting,
  );

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Failed to confirm' }));
    return NextResponse.json(body, { status: res.status });
  }

  const data = await res.json().catch(() => ({ status: 'confirmed' }));
  // Synthetic chat injection happens CLIENT-SIDE in ConfirmationCard.tsx
  // (server-side self-fetch from Next.js route fails with TypeError:fetch failed
  // because of Next.js routing self-loop). Client makes a separate POST
  // to /api/assistant/messages with cookie context already in browser.
  return NextResponse.json(data);
}
