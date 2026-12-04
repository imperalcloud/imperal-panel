import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

export const dynamic = 'force-dynamic';

const EMPTY = {
  total_actions: 0,
  byollm_actions: 0,
  platform_actions: 0,
  tokens_in: 0,
  tokens_out: 0,
  month: '',
};

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json(EMPTY);

  const userId = session.imperal_id || session.user_id;

  try {
    // Per-user usage
    const res = await gwFetch(`/v1/internal/config/llm/usage/${encodeURIComponent(userId)}`);
    if (!res.ok) return NextResponse.json({ ...EMPTY, month: new Date().toISOString().slice(0, 7) });

    const raw = await res.json();
    const totalCalls = Number(raw.calls ?? 0);
    const byollmCalls = Number(raw.byollm_calls ?? 0);
    return NextResponse.json({
      total_actions: totalCalls,
      byollm_actions: byollmCalls,
      platform_actions: totalCalls - byollmCalls,
      tokens_in: Number(raw.input_tokens ?? 0),
      tokens_out: Number(raw.output_tokens ?? 0),
      month: new Date().toISOString().slice(0, 7),
    });
  } catch {
    return NextResponse.json({ ...EMPTY, month: new Date().toISOString().slice(0, 7) });
  }
}
