import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { randomBytes } from 'crypto';
import { getSharedRedis } from '@/lib/redis';
import { mintSetupToken } from '@/lib/setup-token';
import Redis from 'ioredis';
import SubmitButton from './SubmitButton';
import PasswordInput from '../_components/PasswordInput';
import { casesApiUrl, gatewayUrl } from "@/lib/endpoints";
import { clientIpHeader } from '@/lib/client-ip';
import { SESSION_PREFIX } from '@/lib/session';

const COOKIE = process.env.SESSION_COOKIE_NAME || '__sl_session';
const IS_PROD = process.env.NODE_ENV === 'production';
const CASES_KEY: string = (() => {
  const _v = process.env.SHARELOCK_API_KEY;
  if (!_v) throw new Error('SHARELOCK_API_KEY env var is required');
  return _v;
})();
async function doLogin(formData: FormData): Promise<void> {
  'use server';
  const email = (formData.get('email') as string || '').trim().toLowerCase();
  const password = formData.get('password') as string || '';

  // `next` lets a deep-link (e.g. /cli-authorize for `imperal-mcp login`) survive
  // the login round-trip. Only a safe internal path is honored (no protocol-relative
  // `//host`, no absolute URL) to prevent open-redirect.
  const rawNext = (formData.get('next') as string) || '';
  const safeNext = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/assistant';
  const errReturn = (msg: string) =>
    redirect(`/login?error=${encodeURIComponent(msg)}${safeNext !== '/assistant' ? `&next=${encodeURIComponent(safeNext)}` : ''}`);

  if (!email || !password) errReturn('Email and password are required');

  let redis: Redis | null = null;

  try {
    // 1. Authenticate via Auth Gateway
    const authRes = await fetch(`${gatewayUrl()}/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await clientIpHeader()) },
      body: JSON.stringify({ email, password }),
    });

    if (!authRes.ok) {
      const err = await authRes.json().catch(() => ({}));
      errReturn(err.detail || 'Invalid email or password');
    }

    const { access_token } = await authRes.json();
    const payload = JSON.parse(Buffer.from(access_token.split('.')[1], 'base64').toString());

    // 2. Get full profile (includes cases_user_id from DB)
    const meRes = await fetch(`${gatewayUrl()}/v1/auth/me`, { headers: { 'Authorization': `Bearer ${access_token}` } });
    const profile = meRes.ok ? await meRes.json() : {};

    const isAdmin = payload.role === 'admin' || payload.role === 'platform_admin' || (payload.scopes || []).includes('*');
    const imperialId = payload.sub;

    // Card-confirmed gate (owner design 2026-07-29, extended 2026-07-29 to cover
    // THIS login path too -- the SSO-handoff gate in api/auth/exchange/route.ts
    // only covers signup-via-imperal.io; a user who signed up, skipped the card
    // step (e.g. reloaded the page), and came back later via plain email+password
    // login was falling through this completely separate path with NO check at
    // all, landing in /assistant as a free user with the 10,000 starter grant and
    // no card on file. Same rule, same server-side check (never trust the
    // client): a pending_plan that is a real paid plan requires an ACTIVE
    // subscription on that plan before a session is issued.
    if (!isAdmin) {
      const attrs = (profile.attributes ?? {}) as Record<string, unknown>;
      const pendingPlan =
        typeof attrs.pending_plan === 'string' ? attrs.pending_plan.toLowerCase().trim() : null;
      // Rebuilt 2026-08-13, same rewrite as api/auth/exchange/route.ts.
      //
      // This gate used to answer the billing question BY ITSELF, twice over:
      //   * `cardRequired = pending_plan not in (free, enterprise)` -- a guess
      //     from a plan NAME, so a paid contract seat looked free and a comped
      //     seat on a paid-looking plan was asked for a card it never needed;
      //   * `sub.plan === pendingPlan` -- a name match that a contract customer
      //     could never satisfy (pending said 'pro', the real subscription was
      //     'enterprise'), and that seven users on the retired 'micro' plan
      //     could never satisfy either. They added a card and were asked again,
      //     forever. 11 live accounts were stuck this way.
      //
      // The server owns billing, so the server answers: GET /v1/billing/
      // subscription returns card_required, computed from the subscription's
      // declared billing_mode and the amount that will really be charged
      // (auth-gw app/billing/billing_mode.py). This path only ENFORCES it.
      //
      // Fixing exchange/route.ts alone was NOT enough: that covers the
      // signup/SSO handoff, while THIS is the plain email+password login. Both
      // had their own copy of the rule, so a contract customer bounced here
      // even after the other gate was fixed. One rule, one owner, both paths.
      if (pendingPlan) {
        let active = false;
        let cardRequired = true;
        try {
          const subRes = await fetch(`${gatewayUrl()}/v1/billing/subscription`, {
            headers: { Authorization: `Bearer ${access_token}` },
            cache: 'no-store',
          });
          const sub = subRes.ok
            ? ((await subRes.json()) as {
                plan: string;
                status: string;
                card_required?: boolean;
              })
            : null;
          // An ACTIVE subscription lets the user in, whatever it is NAMED. The
          // old `sub.plan === pendingPlan` test is gone: pending_plan is a
          // signup breadcrumb, not a billing fact, and it drifts (retired
          // plans, contract upgrades) while the subscription itself is right.
          active = !!sub && ['active', 'past_due', 'trialing'].includes(sub.status);
          // Whether a card is needed is the SERVER's answer. Only overwrite the
          // safe default when the field is actually present, so an older
          // gateway degrades to the previous behaviour instead of silently
          // waving everyone through.
          if (sub && typeof sub.card_required === 'boolean') {
            cardRequired = sub.card_required;
          }
        } catch {
          // Gateway unreachable: fail CLOSED, exactly as before -- a paid
          // self-serve signup is never let in on a network error. A declared
          // off-card account can only be recognised by a successful read, so
          // this stays conservative on purpose.
          active = false;
        }
        if (cardRequired && !active) {
          // Dead end fixed 2026-07-29: instead of erroring back onto this same
          // form with no way forward, send the user to a page that can
          // actually finish the job -- add the card, or explicitly choose Free.
          const setupToken = await mintSetupToken({
            access_token,
            imperial_id: imperialId,
            email: profile.email || email,
            pending_plan: pendingPlan!,
          });
          redirect(`/complete-payment?t=${setupToken}`);
        }
      }
    }

    // 3. Get or create Cases API user ID, stored in auth gateway DB (single authoritative source)
    let casesUserId: number | null = profile.cases_user_id || null;

    if (!casesUserId) {
      // First login, create user in Cases API
      try {
        const createRes = await fetch(`${casesApiUrl()}/users`, {
          method: 'POST',
          headers: { 'x-api-key': CASES_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: email.split('@')[0], email }),
        });
        if (createRes.ok) {
          const created = await createRes.json();
          casesUserId = created.id;

          // Save to auth gateway DB permanently
          await fetch(`${gatewayUrl()}/v1/auth/users/${imperialId}/cases-uid`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cases_user_id: casesUserId }),
          });
        }
      } catch {}
    }

    if (!casesUserId) casesUserId = 1;

    // 4. Create session
    redis = getSharedRedis();

    const token = randomBytes(32).toString('hex');

    await redis.set(`${SESSION_PREFIX}${token}`, JSON.stringify({
      uid: imperialId,
      user_id: casesUserId,
      platform: 'imperal-cloud',
      role: isAdmin ? 'admin' : 'user',
      email: profile.email || email,
      display_name: profile.email || email,
      status: 'active',
      case_limit: null,
      imperal_id: imperialId,
      tenant_id: payload.tenant_id || 'default',
      scopes: payload.scopes || [],
      attributes: payload.attributes || {},
      auth_gateway_token: access_token,
    }), 'EX', 30 * 24 * 3600);

    const jar = await cookies();
    jar.set(COOKIE, token, {
      httpOnly: true,
      secure: IS_PROD,
      sameSite: 'lax',
      maxAge: 30 * 24 * 3600,
      path: '/',
    });
  } catch (e: any) {
    if (e?.digest?.startsWith('NEXT_REDIRECT')) throw e;
    errReturn('Login failed. Please try again.');
  } finally {
    // redis disconnect removed, shared singleton, never close
  }

  redirect(safeNext);
}

export default async function LoginPage({ searchParams }: { searchParams?: Promise<{ error?: string; next?: string; reset?: string }> }) {
  const params = searchParams ? await searchParams : {};
  const errorMsg = params?.error || null;
  const justReset = params?.reset === '1';
  const nextParam = (typeof params?.next === 'string' && params.next.startsWith('/') && !params.next.startsWith('//')) ? params.next : '';

  return (
    <div className="rounded-2xl border border-gray-800 bg-gray-900/70 backdrop-blur-xl shadow-2xl shadow-black/40 overflow-hidden">
      <div className="h-[3px] bg-gradient-to-r from-blue-500 via-blue-400 to-blue-500" />
      <div className="px-7 py-8">
        <div className="text-center mb-7">
          <img src="/imperal-logo-full-white.svg" alt="Imperal Cloud" className="w-44 h-auto mx-auto" />
          <p className="text-gray-300 text-sm font-medium mt-4 tracking-wide">Welcome to your AI Cloud OS</p>
          <p className="text-gray-600 text-xs mt-1">Sign in to continue</p>
        </div>

        {justReset && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-emerald-900/40 border border-emerald-700 text-emerald-300 text-sm text-center">
            Password updated, please sign in with your new password.
          </div>
        )}
        {errorMsg && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-red-900/40 border border-red-700 text-red-300 text-sm text-center">
            {errorMsg}
          </div>
        )}

        <form action={doLogin} className="space-y-3">
          {nextParam ? <input type="hidden" name="next" value={nextParam} /> : null}
          <div>
            <label className="block text-xs font-medium text-gray-400 mb-1.5">Email</label>
            <input name="email" type="email" required autoFocus autoComplete="email" placeholder="your@email.com"
 className="field-chrome w-full px-4 py-3 rounded-xl border text-body focus:outline-none focus:border-blue-500 text-sm" />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-gray-400">Password</label>
              <a href="/forgot-password" className="text-xs text-blue-400 hover:text-blue-300">Forgot your password?</a>
            </div>
            <PasswordInput name="password" autoComplete="current-password" />
          </div>
          <SubmitButton />
        </form>
      </div>
    </div>
  );
}
