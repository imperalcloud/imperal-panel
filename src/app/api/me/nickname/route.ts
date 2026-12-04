import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';
import { getImperalId } from '@/lib/resolve-user';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const userId = await getImperalId(session);
  if (!userId) return NextResponse.json({ nickname: '' });
  const res = await gwFetch(`/v1/me/nickname?user_id=${userId}`);
  if (!res.ok) return NextResponse.json({ nickname: '' });
  return NextResponse.json(await res.json());
}

export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const userId = await getImperalId(session);
  if (!userId) return NextResponse.json({ error: 'user not found' }, { status: 404 });
  const body = await req.json();
  const res = await gwFetch(`/v1/me/nickname?user_id=${userId}`, {
    method: 'PUT',
    body: JSON.stringify({ ...body, user_id: userId }),
  });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
