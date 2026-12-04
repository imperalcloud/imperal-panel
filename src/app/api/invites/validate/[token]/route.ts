import { NextRequest, NextResponse } from 'next/server';
import { validateInvite } from '@/lib/gateway';

export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await validateInvite(token);
  return NextResponse.json(result);
}
