import { NextRequest, NextResponse } from 'next/server';
import { getSession, getSessionToken } from '@/lib/session';
import { revokeInvite } from '@/lib/gateway';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { id } = await params;
  const token = await getSessionToken();
  const result = await revokeInvite(token!, parseInt(id));
  return NextResponse.json(result);
}
