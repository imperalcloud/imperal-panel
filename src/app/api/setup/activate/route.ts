// Public, finishes the card step for a user stuck at the card-confirmed
// gate. Called AFTER the browser's stripe.confirmSetup() succeeds. Plants
// the first subscription period (no charge now, see auth-gw activate-trial
// docstring) using the access_token stashed server-side in the setup token,
// then internally replays /api/auth/exchange so the real session-building
// logic (Redis session, gateway session registration, cookie) runs exactly
// once, in exactly one place. The browser gets a real logged-in cookie and
// a redirect straight into /assistant, no second login required.
import { NextRequest, NextResponse } from 'next/server';
import { readSetupToken } from '@/lib/setup-token';
import { gatewayUrl } from "@/lib/endpoints";

// Loopback to this same Next.js server, avoids duplicating exchange/route.ts's
// session-building logic. Matches PORT=3002 in the imperal-panel systemd unit.
const SELF = 'http://127.0.0.1:3002';

export async function POST(req: NextRequest) {
  const { t, payment_method_id } = (await req.json().catch(() => ({}))) as {
    t?: string;
    payment_method_id?: string;
  };
  const data = t ? await readSetupToken(t) : null;
  if (!data) return NextResponse.json({ error: 'expired' }, { status: 410 });

  try {
    const activateRes = await fetch(`${gatewayUrl()}/v1/billing/activate-trial`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${data.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: data.pending_plan, period: 'monthly', payment_method_id }),
    });
    if (!activateRes.ok) {
      const err = await activateRes.json().catch(() => ({}));
      return NextResponse.json({ error: err.detail || 'Could not activate plan' }, { status: activateRes.status });
    }
  } catch {
    return NextResponse.json({ error: 'Network error reaching billing' }, { status: 502 });
  }

  return finishLogin(data.access_token);
}

// Calls /api/auth/exchange (server-to-server, redirect: 'manual' so we can
// inspect the real 3xx instead of following it) and reports back HONESTLY.
// Previously this always answered the browser with {ok:true, redirect:
// '/assistant'} no matter what exchange actually did -- if exchange's
// card-confirmed gate didn't yet see the subscription row this same request
// just committed (a brief DB replication lag right after activate-trial's
// commit) it would silently redirect to /complete-payment with NO cookie,
// and the browser would still be told "ok, go to /assistant" -- landing
// there with no session and bouncing straight back to /login. That is the
// exact "card saved but I got logged out, no success/fail shown" bug
// reported 2026-07-29.
async function callExchange(accessToken: string): Promise<{ status: number; location: string | null; setCookie: string | null }> {
  const res = await fetch(`${SELF}/api/auth/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ access_token: accessToken }),
    redirect: 'manual',
  });
  return {
    status: res.status,
    location: res.headers.get('location'),
    setCookie: res.headers.get('set-cookie'),
  };
}

async function finishLogin(accessToken: string): Promise<NextResponse> {
  let result = await callExchange(accessToken);

  // exchange redirects to /complete-payment (not /assistant) when its own
  // card-confirmed gate doesn't see an active subscription yet. Since we
  // JUST committed that subscription row in activate-trial above, the most
  // likely cause is a brief read-after-write lag -- retry once after a
  // short pause before treating it as real.
  if (!result.setCookie && (result.location || '').includes('/complete-payment')) {
    await new Promise((r) => setTimeout(r, 700));
    result = await callExchange(accessToken);
  }

  if (result.setCookie) {
    const res = NextResponse.json({ ok: true, redirect: '/assistant' });
    res.headers.set('set-cookie', result.setCookie);
    return res;
  }

  // Exchange did not issue a session. Report the authority instead of a fake
  // success -- the card WAS verified and saved (activate-trial above
  // succeeded), the user is not stuck, they just need to log in normally;
  // the setup_intent.succeeded webhook is an independent backstop that
  // activates the subscription server-side even if this browser gives up.
  console.error('[setup/activate] exchange did not return a session', {
    status: result.status,
    location: result.location,
  });
  return NextResponse.json(
    {
      error:
        'Your card was saved and your plan is activating, but we could not log you in automatically. Please log in, your account is ready.',
      redirect: '/login',
    },
    { status: 202 },
  );
}
