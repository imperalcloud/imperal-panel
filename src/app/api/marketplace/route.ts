import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getUserExtensions, getAllExtensions } from '@/lib/registry';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const [all, active] = await Promise.all([
    getAllExtensions(),
    getUserExtensions(session.numeric_id),
  ]);
  const activeIds = new Set(active.map((e: any) => e.extension_id));
  return NextResponse.json(all.map((e: any) => ({
    ...e,
    active: activeIds.has(e.id),
  })));
}
