import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwGet, gwPost, gwDelete } from '@/lib/auth-gateway';

export async function GET(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { userId } = await params;
  const data = await gwGet(`/v1/users/${userId}/extensions`);
  return NextResponse.json(data || []);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { userId } = await params;
  const body = await req.json();
  const res = await gwPost(`/v1/users/${userId}/extensions`, body);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { userId } = await params;
  const { searchParams } = new URL(req.url);
  const appId = searchParams.get('app_id');
  if (!appId) {
    return NextResponse.json({ error: 'app_id query param required' }, { status: 400 });
  }
  const res = await gwDelete(`/v1/users/${userId}/extensions/${appId}`);
  // Handle both JSON and non-JSON responses (Auth Gateway may return 204 No Content)
  try {
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ status: 'revoked' });
  }
}
