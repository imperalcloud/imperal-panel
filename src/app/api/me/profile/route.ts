import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwGet } from '@/lib/auth-gateway';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const userId = session.imperal_id || session.user_id;
  const data = await gwGet(`/v1/users/${userId}`);
  if (!data) return NextResponse.json({ created_at: '' });
  return NextResponse.json({ created_at: data.created_at || '' });
}
