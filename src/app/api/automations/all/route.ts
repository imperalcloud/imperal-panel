import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

/**
 * GET /api/automations/all, returns ALL automation rules (admin only).
 * Used by the Activity page to show a global automations overview.
 * Enriches each rule with user_email resolved from Auth Gateway.
 */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const isAdmin = (session as any).role === 'admin';
  if (!isAdmin) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const tenantId = (session as any).tenant_id || 'default';

  // Get user timezone
  const userId = (session as any).imperal_id || (session as any).uid || '';
  let userTz = (session as any).attributes?.timezone || '';
  if (!userTz) {
    try {
      const uRes = await fetch(`${gatewayUrl()}/v1/users/${userId}`, {
        headers: { 'X-Service-Token': TOKEN }, cache: 'no-store',
      });
      if (uRes.ok) {
        const uData = await uRes.json();
        userTz = uData?.attributes?.timezone || '';
      }
    } catch {}
  }

  try {
    // Fetch rules + all users in parallel
    const tzParam = userTz ? `&timezone=${encodeURIComponent(userTz)}` : '';
    const [rulesRes, usersRes] = await Promise.all([
      fetch(
        `${gatewayUrl()}/v1/automations/internal/all?tenant_id=${tenantId}${tzParam}`,
        { headers: { 'X-Service-Token': TOKEN }, cache: 'no-store' }
      ),
      fetch(
        `${gatewayUrl()}/v1/users?limit=200&include_inactive=true`,
        { headers: { 'X-Service-Token': TOKEN }, cache: 'no-store' }
      ),
    ]);

    if (!rulesRes.ok) return NextResponse.json([]);
    const rules = await rulesRes.json();
    const list = Array.isArray(rules) ? rules : rules?.rules || rules?.items || [];

    // Build user_id → email map
    const userMap: Record<string, string> = {};
    if (usersRes.ok) {
      const usersData = await usersRes.json();
      const users = usersData?.items || (Array.isArray(usersData) ? usersData : []);
      for (const u of users) {
        const id = u.imperal_id || u.user_id || u.id;
        if (id) userMap[id] = u.email || id;
      }
    }

    // Enrich each rule with user_email
    const enriched = list.map((rule: any) => ({
      ...rule,
      user_email: userMap[rule.user_id] || rule.user_id,
    }));

    return NextResponse.json(enriched);
  } catch {
    return NextResponse.json([]);
  }
}

/**
 * PATCH /api/automations/all?id=123, update an automation rule (admin only).
 * Used by the Activity page to toggle rule status (active/paused).
 */
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session || (session as any).role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const ruleId = searchParams.get('id');
  if (!ruleId) return NextResponse.json({ error: 'id required' }, { status: 400 });

  const body = await req.json();
  try {
    const res = await fetch(`${gatewayUrl()}/v1/automations/internal/${ruleId}`, {
      method: 'PATCH',
      headers: { 'X-Service-Token': TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return NextResponse.json({ error: 'Failed' }, { status: res.status });
    const data = await res.json();
    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
