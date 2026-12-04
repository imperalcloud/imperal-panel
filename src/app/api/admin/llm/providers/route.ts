import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwGet } from '@/lib/auth-gateway';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  try {
    const data = await gwGet('/v1/internal/config/llm/providers');
    return NextResponse.json(data ?? []);
  } catch {
    return NextResponse.json([]);
  }
}
