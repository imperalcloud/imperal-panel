import { NextRequest, NextResponse } from 'next/server';
import { fetchDeveloper } from '@/lib/marketplace';

export async function GET(req: NextRequest, { params }: { params: Promise<{ developerId: string }> }) {
  const { developerId } = await params;
  const data = await fetchDeveloper(developerId);
  if (!data) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json(data);
}
