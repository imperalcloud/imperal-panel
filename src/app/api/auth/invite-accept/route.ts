import { NextRequest, NextResponse } from 'next/server';
import { gatewayUrl } from "@/lib/endpoints";


export async function POST(req: NextRequest) {
  const body = await req.json();
  const callbackUrl = `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback`;
  try {
    const res = await fetch(`${gatewayUrl()}/auth/invite-accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, return_url: callbackUrl }),
    });
    return NextResponse.json(await res.json(), { status: res.status });
  } catch {
    return NextResponse.json({ error: 'gateway_unavailable' }, { status: 503 });
  }
}
