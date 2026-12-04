import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwGet, gwPut } from '@/lib/auth-gateway';
import { registryUrl } from "@/lib/endpoints";

const KEY: string = (() => {
  const _v = process.env.REGISTRY_API_KEY;
  if (!_v) throw new Error('REGISTRY_API_KEY env var is required');
  return _v;
})();
export async function GET(req: NextRequest, { params }: { params: Promise<{ appId: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { appId } = await params;

  // Fetch from Registry + Auth Gateway config store in parallel
  const [regRes, gwData] = await Promise.all([
    fetch(`${registryUrl()}/v1/apps/${appId}/settings`, {
      headers: { 'x-api-key': KEY },
      cache: 'no-store',
    }),
    gwGet(`/v1/internal/config/app/${appId}?tenant_id=default&app_id=${appId}`).catch(() => null),
  ]);

  if (!regRes.ok) {
    return NextResponse.json({ error: 'Failed to load settings' }, { status: regRes.status });
  }

  const data = await regRes.json();

  // Merge context section from Auth Gateway config store
  const gwContext = gwData?.config?.context;
  if (gwContext && typeof gwContext === 'object') {
    data.context = gwContext;
  }

  return NextResponse.json(data);
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ appId: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const { appId } = await params;
  const body = await req.json();

  // Separate context settings (Auth Gateway) from other settings (Registry)
  const { context, ...registryBody } = body;

  const results: { registry?: any; context?: any } = {};

  // Send non-context settings to Registry
  if (Object.keys(registryBody).length > 0) {
    const regRes = await fetch(`${registryUrl()}/v1/apps/${appId}/settings`, {
      method: 'PUT',
      headers: { 'x-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(registryBody),
    });
    if (!regRes.ok) {
      const err = await regRes.json().catch(() => ({}));
      return NextResponse.json({ error: err.detail || 'Failed to save to Registry' }, { status: regRes.status });
    }
    results.registry = await regRes.json();
  }

  // Send context settings to Auth Gateway config store
  if (context && typeof context === 'object') {
    const gwRes = await gwPut(
      `/v1/internal/config/app/${appId}?tenant_id=default&app_id=${appId}`,
      { config: { context } }
    );
    if (!gwRes.ok) {
      const err = await gwRes.json().catch(() => ({}));
      return NextResponse.json({ error: err.detail || 'Failed to save context settings' }, { status: gwRes.status });
    }
    results.context = await gwRes.json();
  }

  return NextResponse.json({ updated: true, app_id: appId });
}
