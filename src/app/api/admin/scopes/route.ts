import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwGet, gwPost } from '@/lib/auth-gateway';

/** Map Auth Gateway scope format (name) to Panel format (scope) */
function normalizeScope(s: any) {
  return {
    ...s,
    id: String(s.id),
    scope: s.scope || s.name || `${s.resource}:${s.action}`,
  };
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const params = new URLSearchParams();
  const resource = searchParams.get('resource');
  const source = searchParams.get('source');
  if (resource) params.set('resource', resource);
  if (source) params.set('source', source);
  const data = await gwGet(`/v1/scopes?${params.toString()}`);
  const scopes = Array.isArray(data) ? data.map(normalizeScope) : [];
  return NextResponse.json(scopes);
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json();
  const res = await gwPost('/v1/scopes', body);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
