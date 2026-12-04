import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const userId = (session as any).imperal_id || (session as any).uid || '';
  const tenantId = (session as any).tenant_id || 'default';

  // Get user timezone from session attributes (Session Time Preferences)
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
    const tzParam = userTz ? `&timezone=${encodeURIComponent(userTz)}` : '';
    const res = await fetch(
      `${gatewayUrl()}/v1/automations/internal/all?tenant_id=${tenantId}${tzParam}`,
      { headers: { 'X-Service-Token': TOKEN }, cache: 'no-store' }
    );
    if (!res.ok) return NextResponse.json([]);
    const rules = await res.json();
    const list = Array.isArray(rules) ? rules : rules?.rules || rules?.items || [];

    // ALL users see only their own rules on automations page
    // Admin sees all rules on the Activity page instead
    return NextResponse.json(list.filter((r: any) => r.user_id === userId));
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const userId = (session as any).imperal_id || (session as any).uid || '';
  const tenantId = (session as any).tenant_id || 'default';

  try {
    const res = await fetch(`${gatewayUrl()}/v1/automations/internal/create`, {
      method: 'POST',
      headers: { 'X-Service-Token': TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, user_id: userId, tenant_id: tenantId }),
    });
    const data = await res.json();
    if (!res.ok) return NextResponse.json(data, { status: res.status });
    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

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
    const data = await res.json();
    if (!res.ok) return NextResponse.json(data, { status: res.status });
    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const ruleId = searchParams.get('id');
  if (!ruleId) return NextResponse.json({ error: 'id required' }, { status: 400 });

  try {
    const res = await fetch(`${gatewayUrl()}/v1/automations/internal/${ruleId}`, {
      method: 'DELETE',
      headers: { 'X-Service-Token': TOKEN },
    });
    if (!res.ok) return NextResponse.json({ error: 'Failed' }, { status: res.status });
    try { return NextResponse.json(await res.json()); }
    catch { return NextResponse.json({ status: 'deleted' }); }
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
