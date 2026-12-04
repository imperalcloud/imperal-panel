import { NextRequest, NextResponse } from 'next/server';
import { gatewayUrl } from "@/lib/endpoints";


export async function POST(req: NextRequest) {
  const body = await req.json();
  try {
    const res = await fetch(`${gatewayUrl()}/auth/magic-link`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, platform: 'sharelock' }),
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (e) {
    return NextResponse.json({ error: 'gateway_unavailable' }, { status: 503 });
  }
}
