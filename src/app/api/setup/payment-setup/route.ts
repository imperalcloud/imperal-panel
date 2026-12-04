// Public, creates the Stripe SetupIntent for a user who is stuck at the
// card-confirmed gate (not logged in yet). Proxies straight to auth-gw using
// the access_token stashed server-side in the one-time setup token; the
// browser only ever sees the opaque `t` param, never the access_token.
import { NextRequest, NextResponse } from 'next/server';
import { readSetupToken } from '@/lib/setup-token';
import { gatewayUrl } from "@/lib/endpoints";


export async function POST(req: NextRequest) {
  const { t } = (await req.json().catch(() => ({}))) as { t?: string };
  const data = t ? await readSetupToken(t) : null;
  if (!data) return NextResponse.json({ error: 'expired' }, { status: 410 });

  try {
    const res = await fetch(`${gatewayUrl()}/v1/billing/payment-methods/setup`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${data.access_token}` },
    });
    const body = await res.json().catch(() => ({}));
    return NextResponse.json(body, { status: res.status });
  } catch {
    return NextResponse.json({ error: 'Network error reaching billing' }, { status: 502 });
  }
}
