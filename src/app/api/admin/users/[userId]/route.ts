import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwPatch, gwDelete } from '@/lib/auth-gateway';

/** Convert dot-format scopes (extensions.read) to colon-format (extensions:read) */
function normalizeScopes(scopes: string[]): string[] {
  return scopes.map(s => {
    // Already colon-format or wildcard
    if (s.includes(':') || s === '*') return s;
    // Convert first dot to colon: "extensions.read" -> "extensions:read"
    // But "settings.*" -> "settings:*"
    const dotIdx = s.indexOf('.');
    if (dotIdx > 0) return s.slice(0, dotIdx) + ':' + s.slice(dotIdx + 1);
    return s;
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { userId } = await params;
  const body = await req.json();
  // Normalize scopes format if present
  if (Array.isArray(body.scopes)) {
    body.scopes = normalizeScopes(body.scopes);
  }
  const res = await gwPatch(`/v1/users/${userId}`, body);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { userId } = await params;
  const res = await gwDelete(`/v1/users/${userId}`);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
