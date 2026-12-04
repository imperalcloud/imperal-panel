import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const AUTH_GW_TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || process.env.IMPERAL_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const userId = session.imperal_id || session.uid;

  try {
    const res = await fetch(
      `${gatewayUrl()}/v1/internal/processes/${encodeURIComponent(userId)}`,
      { headers: { 'X-Service-Token': AUTH_GW_TOKEN }, cache: 'no-store' }
    );
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return NextResponse.json(data);
      }
    }

    // Fallback (processes fallback): if the processes endpoint
    // is unavailable or empty, map the user's active extensions to process rows
    // so System Monitor and OPS never show an empty screen.
    const extRes = await fetch(
      `${gatewayUrl()}/v1/users/${encodeURIComponent(userId)}/extensions`,
      { headers: { 'X-Service-Token': AUTH_GW_TOKEN }, cache: 'no-store' }
    );
    if (extRes.ok) {
      const extData = await extRes.json();
      const apps = Array.isArray(extData) ? extData : extData?.extensions || [];
      const fallbackProcesses = apps
        .filter((a: any) => a.has_access && a.enabled !== false)
        .map((a: any) => ({
          name: `State sync: ${a.name || a.app_id}`,
          app_id: a.app_id,
          status: 'running',
          last_run: null,
          interval: '60s',
        }));
      return NextResponse.json(fallbackProcesses);
    }

    return NextResponse.json([]);
  } catch {
    return NextResponse.json([]);
  }
}
