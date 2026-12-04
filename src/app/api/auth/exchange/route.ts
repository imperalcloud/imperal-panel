// SSO handoff endpoint. Accepts an auth-gw access_token via POST form body,
// validates it against auth-gw /v1/auth/me, materializes a Redis session from
// that response, sets the __sl_session cookie, and redirects to /assistant.
//
// Architectural rule (corrected 2026-05-19): auth-gw is the SINGLE source of
// authority for user identity, credentials, role, scopes. Panel does NOT maintain
// its own user table for auth-gw-registered users, the legacy legacy auth
// users table exists only for the historical scrypt-password login flow and is
// untouched by this route. Every field the rest of the panel needs about the
// signed-in user lives in the Redis session blob, which we populate from
// /v1/auth/me. No MySQL involvement.

import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getSharedRedis } from "@/lib/redis";
import { mintSetupToken } from "@/lib/setup-token";
import { gatewayUrl } from "@/lib/endpoints";
import { clientIpHeader } from "@/lib/client-ip";
import { SESSION_PREFIX } from '@/lib/session';

const COOKIE = process.env.SESSION_COOKIE_NAME || "__sl_session";
const IS_PROD = process.env.NODE_ENV === "production";

interface MeResponse {
  imperal_id: string;
  email: string;
  role?: string;
  tenant_id?: string;
  attributes?: Record<string, unknown>;
}

// Build a redirect URL using the public host (panel.imperal.io) rather than
// req.url which behind nginx resolves to localhost:3030.
function publicUrl(req: NextRequest, path: string): URL {
  const host =
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    "panel.imperal.io";
  const proto = req.headers.get("x-forwarded-proto") || "https";
  return new URL(path, `${proto}://${host}`);
}

function redirectWithError(req: NextRequest, code: string): NextResponse {
  return NextResponse.redirect(publicUrl(req, `/login?error=${code}`));
}

interface ReadTokenResult {
  accessToken: string | null;
  refreshToken: string | null;
}

async function readToken(req: NextRequest): Promise<ReadTokenResult> {
  // Accept access_token (+ refresh_token, when the caller has one) from
  // either form-encoded POST (preferred, comes from imperal.io SignupForm /
  // VerifyEmailClient hidden forms) or query-string GET (debugging only).
  // The refresh_token lets this endpoint self-heal a stale access_token
  // (e.g. a 3DS card challenge that runs past the 15-minute JWT lifetime)
  // instead of dead-ending the user on "invalid-token" -- see the retry
  // logic in handle() below.
  const ct = req.headers.get("content-type") || "";
  if (req.method === "POST" && ct.includes("application/x-www-form-urlencoded")) {
    const form = await req.formData();
    return {
      accessToken: form.get("access_token")?.toString() || null,
      refreshToken: form.get("refresh_token")?.toString() || null,
    };
  }
  if (req.method === "POST" && ct.includes("application/json")) {
    const body = (await req.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
    };
    return { accessToken: body.access_token || null, refreshToken: body.refresh_token || null };
  }
  const url = new URL(req.url);
  return {
    accessToken: url.searchParams.get("access_token"),
    refreshToken: url.searchParams.get("refresh_token"),
  };
}

/** Exchange a refresh_token for a fresh access_token via auth-gw. Fail-soft:
 *  any error just means "can't refresh", never throws. */
async function tryRefreshAccessToken(refreshToken: string): Promise<string | null> {
  try {
    const res = await fetch(`${gatewayUrl()}/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await clientIpHeader()) },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string };
    return data.access_token || null;
  } catch {
    return null;
  }
}

async function handle(req: NextRequest): Promise<NextResponse> {
  const { accessToken: initialToken, refreshToken } = await readToken(req);
  if (!initialToken) return redirectWithError(req, "missing-token");
  let accessToken = initialToken;

  // 1. Validate token via auth-gw, single authoritative source for identity.
  // If the access_token has simply expired (15-minute lifetime, easily
  // outlived by a 3DS card challenge or a slow reader on /verify-email) and
  // the caller also handed us a refresh_token, silently mint a fresh
  // access_token and retry ONCE before giving up. Fixes the "invalid token"
  // dead end (2026-07-29): previously any expired token here bounced
  // straight to /login even though a perfectly good refresh_token was sent
  // right alongside it and simply never used.
  let me: MeResponse;
  let attemptedRefresh = false;
  for (;;) {
    try {
      const res = await fetch(`${gatewayUrl()}/v1/auth/me`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      if (res.ok) {
        me = (await res.json()) as MeResponse;
        break;
      }
      if (res.status === 401 && refreshToken && !attemptedRefresh) {
        attemptedRefresh = true;
        const refreshed = await tryRefreshAccessToken(refreshToken);
        if (refreshed) {
          accessToken = refreshed;
          continue; // retry /v1/auth/me with the fresh token
        }
      }
      console.warn(`[exchange] auth-gw /me returned ${res.status}`);
      return redirectWithError(req, "invalid-token");
    } catch (e) {
      console.error("[exchange] auth-gw /me network error", e);
      return redirectWithError(req, "auth-gw-unreachable");
    }
  }

  if (!me.imperal_id || !me.email) {
    console.warn("[exchange] /me response missing required fields", me);
    return redirectWithError(req, "invalid-token");
  }

  // Strict email-verified gate. Auth-gw users created via /v1/auth/signup
  // carry email_verified in attributes; legacy /v1/auth/register users do
  // not (treated as verified to preserve backward compat).
  const attrs = (me.attributes ?? {}) as Record<string, unknown>;
  const hasVerifyFlag = "email_verified" in attrs;
  const verified = attrs.email_verified === true;
  if (hasVerifyFlag && !verified) {
    return redirectWithError(req, "email-not-verified");
  }

  // Card-confirmed gate (owner design 2026-07-29; rebuilt 2026-08-13).
  //
  // WHAT WENT WRONG. This gate used to decide entirely on its own by comparing
  // plan NAMES: `cardRequired = pending_plan not in (free, enterprise)` and
  // then `active = sub.plan === pending_plan`. Both halves were guesses about
  // billing, made in the frontend, and they trapped real users:
  //   * a contract user whose pending_plan said 'pro' while his REAL active
  //     subscription was 'enterprise' could never satisfy `sub.plan ===
  //     pending_plan` -- he entered his card (twice), was told to add a card
  //     again, forever;
  //   * seven users carried pending_plan='micro', a plan that no longer
  //     exists, so nothing could ever match it either.
  // 11 live accounts were stuck in that loop.
  //
  // THE RULE NOW. The server owns the question, because the server owns
  // billing: GET /v1/billing/subscription returns `card_required`, computed
  // from the subscription's declared billing_mode and the amount that will
  // really be charged (auth-gw app/billing/billing_mode.py). The panel only
  // enforces it. Consequences, all intended:
  //   * an ACTIVE subscription lets the user in, whatever it is named -- no
  //     name matching anywhere;
  //   * enterprise/contract/comped seats are never asked for a card (owner:
  //     "для enterprise карту НЕ обязательно");
  //   * a genuinely unpaid self-serve signup is still stopped, exactly as before.
  const pendingPlan =
    typeof attrs.pending_plan === "string" ? attrs.pending_plan.toLowerCase().trim() : null;
  if (pendingPlan) {
    let letIn = false;
    let cardRequired = true;
    try {
      const subRes = await fetch(`${gatewayUrl()}/v1/billing/subscription`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      });
      const sub = subRes.ok
        ? ((await subRes.json()) as {
            plan: string;
            status: string;
            card_required?: boolean;
          })
        : null;
      const activeSub =
        !!sub && ["active", "past_due", "trialing"].includes(sub.status);
      // Older gateway builds omit card_required; falling back to "a paid
      // self-serve plan needs a card" keeps this deploy-order independent.
      cardRequired =
        sub && typeof sub.card_required === "boolean"
          ? sub.card_required
          : !["free", "enterprise"].includes(pendingPlan);
      // An active subscription IS the plan decision. Otherwise, only stop the
      // user when a card is genuinely required.
      letIn = activeSub || !cardRequired;
    } catch {
      // Gateway unreachable: fail CLOSED for paid self-serve plans only, so an
      // outage can never hand out free access -- but never strand a
      // contract/enterprise user behind a card screen they cannot satisfy.
      letIn = ["free", "enterprise"].includes(pendingPlan);
    }
    if (!letIn) {
      // Dead end fixed 2026-07-29: this used to bounce to imperal.io with a
      // ?billing=card-required query param NOTHING on that site ever read --
      // a silent dead end. Now it mints a short-lived token and sends the
      // user to the panel's own /complete-payment page, which can actually
      // finish the job (add the card) or let them explicitly choose Free.
      const setupToken = await mintSetupToken({
        access_token: accessToken,
        imperial_id: me.imperal_id,
        email: me.email,
        pending_plan: pendingPlan!,
      });
      return NextResponse.redirect(publicUrl(req, `/complete-payment?t=${setupToken}`));
    }
  }

  const email = me.email.toLowerCase().trim();
  const role = me.role === "admin" ? "admin" : "user";
  const displayName =
    (typeof attrs.display_name === "string" && attrs.display_name) ||
    email.split("@")[0] ||
    "user";

  // 2. Build session straight from auth-gw response. NO MySQL touch, the
  // panel legacy auth.users table is for legacy scrypt-password logins
  // only; auth-gw-managed identities don't get mirrored there.
  try {
    // Register this browser as a gateway-owned session (SSOT) so it appears in
    // Settings -> Security and can be revoked. Fail-open: a gateway error must
    // never block login.
    let imperalSessionId: string | undefined;
    try {
      const svc = process.env.IMPERAL_SERVICE_TOKEN || process.env.AUTH_SERVICE_TOKEN || "";
      if (svc) {
        const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || undefined;
        const reg = await fetch(`${gatewayUrl()}/v1/auth/sessions/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Service-Token": svc, "X-Acting-User": me.imperal_id },
          body: JSON.stringify({ surface: "web", user_agent: req.headers.get("user-agent") || undefined, ip }),
          signal: AbortSignal.timeout(3000),
        });
        if (reg.ok) imperalSessionId = (await reg.json()).session_id;
      }
    } catch { /* fail-open: login proceeds without a gateway session link */ }

    const sessionToken = randomBytes(32).toString("hex");
    const sessionData = {
      uid: me.imperal_id,
      user_id: me.imperal_id,
      imperal_id: me.imperal_id,
      platform: "imperal-panel",
      role,
      email,
      display_name: displayName,
      status: "active",
      case_limit: null,
      auth_method: "auth-gw",
      imperal_session_id: imperalSessionId,
    };

    const redis = getSharedRedis();
    await redis.set(
      `${SESSION_PREFIX}${sessionToken}`,
      JSON.stringify(sessionData),
      "EX",
      30 * 24 * 3600,
    );

    const response = NextResponse.redirect(publicUrl(req, "/assistant"));
    response.cookies.set(COOKIE, sessionToken, {
      httpOnly: true,
      secure: IS_PROD,
      sameSite: "lax",
      maxAge: 30 * 24 * 3600,
      path: "/",
    });
    return response;
  } catch (e) {
    console.error("[exchange] session create error", e);
    return redirectWithError(req, "exchange-failed");
  }
}

export async function POST(req: NextRequest) {
  return handle(req);
}

// GET supported only as a debugging convenience (e.g. paste a token in URL).
// Prefer POST in production code paths.
export async function GET(req: NextRequest) {
  return handle(req);
}
