import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ turns: [] });
  const userId = (session as any).imperal_id || (session as any).uid || '';
  try {
    const res = await fetch(`${gatewayUrl()}/v1/activity/recent`, {
      headers: { 'X-Service-Token': TOKEN, 'X-Acting-User': userId },
      cache: 'no-store',
    });
    if (!res.ok) return NextResponse.json({ turns: [] });
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ turns: [] });
  }
}
