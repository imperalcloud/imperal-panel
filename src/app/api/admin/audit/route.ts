import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwGet } from '@/lib/auth-gateway';

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const params = new URLSearchParams();
  for (const [key, value] of searchParams.entries()) {
    params.set(key, value);
  }
  const data = await gwGet(`/v1/audit?${params.toString()}`);
  return NextResponse.json(data || []);
}
