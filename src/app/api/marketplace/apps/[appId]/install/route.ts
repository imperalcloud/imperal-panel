import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';
import { getImperalId } from '@/lib/resolve-user';

// The gateway chokepoint owns the disabled-list AND publishes the `extension`
// SSE event on install/uninstall, so the panel makes exactly ONE gateway call
// (the marketplace install record) and surfaces gateway errors instead of
// swallowing them.

// INSTALL = record install + enable extension (gateway removes from disabled list).
export async function POST(req: NextRequest, { params }: { params: Promise<{ appId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { appId } = await params;
  const userId = await getImperalId(session);
  if (!userId) return NextResponse.json({ error: 'user not found' }, { status: 404 });

  try {
    const res = await gwFetch(`/v1/marketplace/apps/${appId}/install?user_id=${userId}`, {
      method: 'POST',
      body: JSON.stringify({ user_id: userId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(data || { error: 'install failed' }, { status: res.status });
    }
    return NextResponse.json(data, { status: res.status });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'install failed' }, { status: 500 });
  }
}

// UNINSTALL = record uninstall + disable extension (gateway adds to disabled list).
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ appId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { appId } = await params;
  const userId = await getImperalId(session);
  if (!userId) return NextResponse.json({ error: 'user not found' }, { status: 404 });

  try {
    const res = await gwFetch(`/v1/marketplace/apps/${appId}/install?user_id=${userId}`, {
      method: 'DELETE',
      body: JSON.stringify({ user_id: userId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(data || { error: 'uninstall failed' }, { status: res.status });
    }
    return NextResponse.json(data, { status: res.status });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'uninstall failed' }, { status: 500 });
  }
}
