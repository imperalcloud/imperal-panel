import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { getSession, getSessionToken } from '@/lib/session';
import { logoutSession } from '@/lib/gateway';
import { gwFetch } from '@/lib/auth-gateway';

export async function POST(_req: NextRequest) {
  const session = await getSession();
  const token = await getSessionToken();
  // Best-effort: revoke this browser's gateway session so it drops from
  // Settings → Security. Never blocks logout.
  if (session?.imperal_session_id) {
    try {
      await gwFetch(
        `/v1/auth/sessions/${session.imperal_session_id}/revoke`,
        { method: 'POST' },
        session.imperal_id,
      );
    } catch { /* best-effort */ }
  }
  if (token) await logoutSession(token);
  const cookieStore = await cookies();
  cookieStore.delete(process.env.SESSION_COOKIE_NAME || '__sl_session');
  return NextResponse.json({ ok: true });
}
