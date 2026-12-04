import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwGet, gwPut } from '@/lib/auth-gateway';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { appId } = await params;
  // Read from Unified Config Store
  const config = await gwGet(`/v1/internal/config/app/${appId}`);
  const raw = config?.config?.access_policy || {};
  // Normalize: merge top-level denied_* into flat structure for UI
  // UI reads denied_roles/denied_users at top level
  const policy = {
    mode: raw.mode || 'public',
    required_scopes: raw.required_scopes || [],
    denied_roles: [...new Set([
      ...(raw.exceptions?.denied_roles || []),
      ...(raw.denied_roles || []),
    ])],
    denied_users: [...new Set([
      ...(raw.exceptions?.denied_users || []),
      ...(raw.denied_users || []),
    ])],
  };
  return NextResponse.json(policy);
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { appId } = await params;
  const raw = await req.json();
  // Normalize: ensure denied_roles/denied_users are inside exceptions (canonical location)
  // Backend reads from exceptions.denied_*, this is the authoritative source
  const policy = {
    mode: raw.mode || 'public',
    required_scopes: raw.required_scopes || [],
    exceptions: {
      denied_roles: raw.denied_roles || raw.exceptions?.denied_roles || [],
      denied_users: raw.denied_users || raw.exceptions?.denied_users || [],
    },
  };
  // Write to Unified Config Store (deep-merges)
  const res = await gwPut(`/v1/internal/config/app/${appId}`, { config: { access_policy: policy } });
  try {
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    if (res.ok) return NextResponse.json({ status: 'saved' });
    return NextResponse.json({ detail: 'Failed to save policy' }, { status: res.status });
  }
}
