import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

const EMPTY = { used: 0, limit: 0, period: 'month', completed: 0, failed: 0, cancelled: 0, partial_failure: 0, fabrication: 0, integrity_failure: 0 };

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json(EMPTY);

  const userId = session.imperal_id || session.uid;
  const role = session.role || 'user';
  
  // scope=platform → admin sees ALL actions (for Dashboard cards)
  // scope=user (default) → always per-user (for SystemTray counter, Activity page)
  const scope = req.nextUrl.searchParams.get('scope') || 'user';
  const isAdminView = scope === 'platform' && role === 'admin';

  const from = req.nextUrl.searchParams.get('from') || '';
  const to = req.nextUrl.searchParams.get('to') || '';
  const statsParams = new URLSearchParams();
  statsParams.set('user_id', userId);
  // Auth Gateway checks "admin=true" to enable show_all
  if (isAdminView) statsParams.set('admin', 'true');
  if (from) statsParams.set('from', from);
  if (to) statsParams.set('to', to);

  try {
    const res = await fetch(
      `${gatewayUrl()}/v1/internal/actions/stats?${statsParams.toString()}`,
      { headers: { 'X-Service-Token': TOKEN }, cache: 'no-store' }
    );
    if (!res.ok) return NextResponse.json(EMPTY);
    const data = await res.json();
    return NextResponse.json({
      used: data.total_actions ?? 0,
      limit: data.action_limit ?? 0,
      period: data.month || 'month',
      completed: data.completed ?? 0,
      failed: data.failed ?? 0,
      cancelled: data.cancelled ?? 0,
      partial_failure: data.partial_failure ?? 0,
      fabrication: data.fabrication ?? 0,
      integrity_failure: data.integrity_failure ?? 0,
      llm_total_calls: data.llm_total_calls ?? 0,
      llm_total_tokens: data.llm_total_tokens ?? 0,
      llm_by_model: data.llm_by_model ?? [],
    });
  } catch {
    return NextResponse.json(EMPTY);
  }
}
