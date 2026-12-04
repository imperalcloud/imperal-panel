import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  try {
    const res = await gwFetch('/v1/internal/config/llm/usage');
    if (!res.ok) {
      return NextResponse.json({
        total_calls: 0, byollm_users: 0, total_tokens_in: 0,
        total_tokens_out: 0, failover_events: 0, avg_latency_ms: 0,
      });
    }
    const raw = await res.json();
    // Map Redis aggregated fields to UI format
    const totalCalls = Number(raw.calls ?? 0);
    const totalLatency = Number(raw.total_latency_ms ?? 0);
    return NextResponse.json({
      total_calls: totalCalls,
      byollm_users: Number(raw.byollm_calls ?? 0),
      total_tokens_in: Number(raw.input_tokens ?? 0),
      total_tokens_out: Number(raw.output_tokens ?? 0),
      failover_events: Number(raw.failover_calls ?? 0),
      avg_latency_ms: totalCalls > 0 ? Math.round(totalLatency / totalCalls) : 0,
    });
  } catch {
    return NextResponse.json({
      total_calls: 0, byollm_users: 0, total_tokens_in: 0,
      total_tokens_out: 0, failover_events: 0, avg_latency_ms: 0,
    });
  }
}
