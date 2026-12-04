import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

/**
 * BFF for the `webbee login` device-code flow (RFC 8628). The /device page
 * POSTs the short user_code the CLI displayed. We approve the pending device
 * authorization on the auth gateway acting as the logged-in user
 * (service-token + X-Acting-User), which binds that code to this identity.
 * The CLI, polling /v1/auth/cli/device/token, then receives its tokens.
 * A valid panel session is required (middleware also gates the /device page).
 * Nothing sensitive is minted here; approval only ties the user to a code the
 * CLI already holds.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: { user_code?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }

  const user_code = (body.user_code || '').trim();
  if (!user_code) {
    return NextResponse.json({ error: 'user_code is required' }, { status: 400 });
  }

  const res = await gwFetch(
    '/v1/auth/cli/device/approve',
    { method: 'POST', body: JSON.stringify({ user_code }) },
    session.imperal_id,
  );
  if (!res.ok) {
    // 400/404 from the gateway = unknown or expired code. Surface a clean
    // message so the page can show it and let the user re-check and retry.
    const known = res.status === 400 || res.status === 404;
    return NextResponse.json(
      {
        error: known
          ? 'That code is invalid or has expired. Re-check the code in your terminal.'
          : 'Authorization failed. Please try again.',
      },
      { status: known ? 400 : 502 },
    );
  }
  return NextResponse.json({ status: 'approved' });
}
