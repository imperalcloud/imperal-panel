import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

// In-memory cache (10s TTL), avoids hitting Auth Gateway on every page load
let _cache: { count: number; expires: number; userId: string } | null = null;

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ count: 0 });

  const userId = (session as any).imperal_id || (session as any).uid || '';
  const tenantId = (session as any).tenant_id || 'default';
  const isAdmin = (session as any).role === 'admin';

  // Check cache
  if (_cache && _cache.userId === userId && Date.now() < _cache.expires) {
    return NextResponse.json({ count: _cache.count });
  }

  try {
    const res = await fetch(
      `${gatewayUrl()}/v1/automations/internal/all?tenant_id=${tenantId}`,
      { headers: { 'X-Service-Token': TOKEN }, cache: 'no-store' }
    );
    if (!res.ok) return NextResponse.json({ count: 0 });
    const rules = await res.json();
    const list = Array.isArray(rules) ? rules : rules?.rules || rules?.items || [];
    const userRules = isAdmin ? list : list.filter((r: any) => r.user_id === userId);
    const activeCount = userRules.filter((r: any) => r.status === 'active').length;
    _cache = { count: activeCount, expires: Date.now() + 10_000, userId };
    return NextResponse.json({ count: activeCount });
  } catch {
    return NextResponse.json({ count: 0 });
  }
}
