import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwPatch, gwDelete } from '@/lib/auth-gateway';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ roleId: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { roleId } = await params;
  const body = await req.json();

  // Extract cascade flag from body and pass as query param (Auth Gateway expects it as query)
  const cascade = body.cascade === true;
  delete body.cascade;

  const queryStr = cascade ? '?cascade=true' : '';
  const res = await gwPatch(`/v1/roles/${roleId}${queryStr}`, body);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ roleId: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { roleId } = await params;
  const res = await gwDelete(`/v1/roles/${roleId}`);
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
