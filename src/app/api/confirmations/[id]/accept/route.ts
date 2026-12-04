import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

export const dynamic = 'force-dynamic';

// Structured accept (2026-06-18): proxies to the gateway /accept endpoint,
// which marks the confirmation AND wakes the backend via a structured
// confirmation_control signal (no client-side synthetic "Подтверждаю." message,
// no hardcoded language: ICNLI). Mirrors the /confirm proxy.
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const acting = session.imperal_id || session.user_id;

  const res = await gwFetch(
    `/v1/confirmations/${id}/accept`,
    { method: 'POST' },
    acting,
  );

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Failed to confirm' }));
    return NextResponse.json(body, { status: res.status });
  }

  const data = await res.json().catch(() => ({ status: 'confirmed' }));
  return NextResponse.json(data);
}
