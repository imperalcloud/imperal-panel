import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

/**
 * BFF for `imperal-mcp login`: the /cli-authorize page POSTs here after the
 * user consents. We mint the one-time CLI code on the auth gateway, acting as
 * the logged-in user (service-token + X-Acting-User), and return it so the
 * page can redirect to the CLI's loopback. The gateway enforces the
 * loopback-only redirect_uri + PKCE binding + single-use; we re-check loopback
 * here as defense-in-depth and require a valid panel session.
 */
function isLoopback(redirectUri: string): boolean {
  try {
    const u = new URL(redirectUri);
    return u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body: { redirect_uri?: string; state?: string; code_challenge?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  }

  const { redirect_uri, state, code_challenge } = body;
  if (!redirect_uri || !state || !code_challenge) {
    return NextResponse.json({ error: 'redirect_uri, state and code_challenge are required' }, { status: 400 });
  }
  if (!isLoopback(redirect_uri)) {
    return NextResponse.json({ error: 'redirect_uri must be a loopback address' }, { status: 400 });
  }

  const res = await gwFetch(
    '/v1/auth/cli/codes',
    { method: 'POST', body: JSON.stringify({ redirect_uri, state, code_challenge }) },
    session.imperal_id,
  );
  if (!res.ok) {
    return NextResponse.json({ error: 'failed to mint code' }, { status: 502 });
  }
  const data = await res.json();
  return NextResponse.json({ code: data.code });
}
