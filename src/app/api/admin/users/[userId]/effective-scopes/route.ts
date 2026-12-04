import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwGet } from '@/lib/auth-gateway';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { userId } = await params;
  const data = await gwGet(`/v1/scopes/effective/${userId}`);
  return NextResponse.json(data || []);
}
