import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwGet, gwPost } from '@/lib/auth-gateway';

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const roles = await gwGet('/v1/roles');
  return NextResponse.json(roles || []);
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const body = await req.json();
  const res = await gwPost('/v1/roles', body);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
