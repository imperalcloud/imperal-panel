import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ appId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { appId } = await params;

  try {
    const res = await fetch(
      `${gatewayUrl()}/v1/internal/actions/stats/extension/${encodeURIComponent(appId)}`,
      { headers: { 'X-Service-Token': TOKEN }, cache: 'no-store' }
    );
    if (!res.ok) {
      console.error(`[ext-stats] ${appId}: HTTP ${res.status}`);
      return NextResponse.json({ total_actions: 0, users: 0, success_rate: 0, avg_duration_ms: 0, by_function: [], month: '' });
    }
    const data = await res.json();
    return NextResponse.json(data);
  } catch (e: any) {
    console.error(`[ext-stats] ${appId}: ${e.message}`);
    return NextResponse.json({ total_actions: 0, users: 0, success_rate: 0, avg_duration_ms: 0, by_function: [], month: '' });
  }
}
