// Public, no session required (the user is, by definition, not logged in
// yet). Reads the one-time setup token and returns just enough to render an
// honest explanation: which plan, its price, and what the 10,000 starter
// credits already granted at signup mean. Never returns the access_token.
import { NextRequest, NextResponse } from 'next/server';
import { readSetupToken } from '@/lib/setup-token';
import { gatewayUrl } from "@/lib/endpoints";


export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('t') || '';
  const data = await readSetupToken(token);
  if (!data) {
    return NextResponse.json({ error: 'expired' }, { status: 410 });
  }

  let price: number | null = null;
  let planName = data.pending_plan;
  try {
    const res = await fetch(`${gatewayUrl()}/v1/billing/plans`, { cache: 'no-store' });
    if (res.ok) {
      const plans = (await res.json()) as Array<{ name: string; price: number }>;
      const plan = plans.find((p) => p.name.toLowerCase() === data.pending_plan.toLowerCase());
      if (plan) {
        price = plan.price;
        planName = plan.name;
      }
    }
  } catch {
    // fail-open, the page still renders with just the plan slug
  }

  return NextResponse.json({
    email: data.email,
    plan: planName,
    price_usd: price,
  });
}
