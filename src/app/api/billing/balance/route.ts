import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

const EMPTY = { balance: 0, plan: 'free', status: 'active', cap: 0, included_tokens: 0 };

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json(EMPTY);
  const userId = session.imperal_id || session.uid;
  try {
    const res = await fetch(
      `${gatewayUrl()}/v1/billing/internal/balance/${encodeURIComponent(userId)}`,
      { headers: { 'X-Service-Token': TOKEN }, cache: 'no-store' }
    );
    if (!res.ok) return NextResponse.json(EMPTY);
    const data = await res.json();
    return NextResponse.json({
      balance: data.balance ?? 0,
      plan: data.plan ?? 'free',
      status: data.status ?? 'active',
      cap: data.cap ?? 0,
      included_tokens: data.included_tokens ?? 0,
    });
  } catch {
    return NextResponse.json(EMPTY);
  }
}
