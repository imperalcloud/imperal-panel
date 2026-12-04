// One-time "complete your payment setup" token (2026-07-29 fix).
//
// Problem this solves: the card-confirmed gate (login/page.tsx +
// api/auth/exchange/route.ts) used to hard-stop a user who picked a paid
// plan but never finished the $0 card step with a plain error message and
// NOWHERE to go -- they could not log in, and the only card-capture UI
// (StripeSubscribeModal) lives inside /assistant, which the gate itself
// blocks. Dead end.
//
// Fix: instead of bouncing to a dead-end error, the gate mints a short-lived
// opaque token that maps (server-side only, in Redis) to the just-validated
// auth-gw access_token + a snapshot of the pending plan. It redirects to the
// public /complete-payment page, which uses this token (never the raw
// access_token, which never touches the browser) to either finish the card
// step or explicitly downgrade to Free -- both of which end in a real
// logged-in session, no restart-the-whole-signup required.
import { randomBytes } from 'crypto';
import { getSharedRedis } from '@/lib/redis';

const PREFIX = process.env.SETUP_TOKEN_REDIS_PREFIX || 'imperal:setup-token:';
const TTL_SECONDS = 15 * 60; // 15 minutes, long enough to read the page and pay, short enough to be safe

export interface SetupTokenData {
  access_token: string;
  imperial_id: string;
  email: string;
  pending_plan: string;
}

export async function mintSetupToken(data: SetupTokenData): Promise<string> {
  const redis = getSharedRedis();
  const token = randomBytes(24).toString('hex');
  await redis.set(`${PREFIX}${token}`, JSON.stringify(data), 'EX', TTL_SECONDS);
  return token;
}

export async function readSetupToken(token: string): Promise<SetupTokenData | null> {
  if (!token || !/^[a-f0-9]{48}$/.test(token)) return null;
  const redis = getSharedRedis();
  const raw = await redis.get(`${PREFIX}${token}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SetupTokenData;
  } catch {
    return null;
  }
}

export async function consumeSetupToken(token: string): Promise<void> {
  if (!token) return;
  const redis = getSharedRedis();
  await redis.del(`${PREFIX}${token}`);
}
