import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwPatch } from '@/lib/auth-gateway';
import { getImperalId } from '@/lib/resolve-user';

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const { timezone } = await req.json();
  if (!timezone) return NextResponse.json({ error: 'timezone required' }, { status: 400 });
  const userId = await getImperalId(session);
  if (!userId) return NextResponse.json({ error: 'User not found' }, { status: 404 });
  const res = await gwPatch(`/v1/users/${userId}`, { attributes: { timezone } });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return NextResponse.json(err, { status: res.status });
  }
  return NextResponse.json({ status: 'updated', timezone });
}
