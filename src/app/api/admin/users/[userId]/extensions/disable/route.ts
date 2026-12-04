import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

export async function POST(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { userId } = await params;
  const body = await req.json();
  const res = await gwFetch(`/v1/users/${userId}/extensions/disable`, { method: 'POST', body: JSON.stringify(body) });
  try { return NextResponse.json(await res.json()); } catch { return NextResponse.json({ status: 'disabled' }); }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { userId } = await params;
  const appId = new URL(req.url).searchParams.get('app_id');
  if (!appId) return NextResponse.json({ error: 'app_id required' }, { status: 400 });
  const res = await gwFetch(`/v1/users/${userId}/extensions/disable/${appId}`, { method: 'DELETE' });
  try { return NextResponse.json(await res.json()); } catch { return NextResponse.json({ status: 'enabled' }); }
}
