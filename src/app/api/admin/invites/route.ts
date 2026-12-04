import { NextRequest, NextResponse } from 'next/server';
import { getSession, getSessionToken } from '@/lib/session';
import { createInvite, listInvites } from '@/lib/gateway';

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const token = await getSessionToken();
  try {
    const invites = await listInvites(token!);
    return NextResponse.json(Array.isArray(invites) ? invites : []);
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const token = await getSessionToken();
  const body = await req.json();
  const result = await createInvite(token!, body);
  return NextResponse.json(result);
}
