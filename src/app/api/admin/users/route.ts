import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwGet, gwPost } from '@/lib/auth-gateway';

/** Convert dot-format scopes to colon-format for display consistency */
function normalizeScopes(scopes: string[]): string[] {
  return scopes.map(s => {
    if (s.includes(':') || s === '*') return s;
    const dotIdx = s.indexOf('.');
    if (dotIdx > 0) return s.slice(0, dotIdx) + ':' + s.slice(dotIdx + 1);
    return s;
  });
}

function normalizeUser(u: any) {
  return {
    ...u,
    scopes: Array.isArray(u.scopes) ? normalizeScopes(u.scopes) : [],
  };
}

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const data = await gwGet('/v1/users?include_inactive=true');
  const users = Array.isArray(data) ? data : data?.items || [];
  return NextResponse.json(users.map(normalizeUser));
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json();
  const res = await gwPost('/v1/users', body);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
