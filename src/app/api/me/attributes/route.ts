import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch, gwPatch } from '@/lib/auth-gateway';
import { getImperalId } from '@/lib/resolve-user';

/**
 * GET /api/me/attributes, read fresh user attributes from Auth Gateway.
 * PATCH /api/me/attributes, update own user attributes (timezone, assistant_name, etc.)
 */

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const userId = await getImperalId(session);
  if (!userId) return NextResponse.json({ error: 'User not found' }, { status: 404 });

  const res = await gwFetch(`/v1/users/${userId}`);
  if (!res.ok) {
    // Fallback to session attributes
    return NextResponse.json({ attributes: session.attributes || {} });
  }
  const user = await res.json();
  return NextResponse.json({ attributes: user?.attributes || {} });
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const body = await req.json();
  if (!body || typeof body !== 'object' || Object.keys(body).length === 0) {
    return NextResponse.json({ error: 'attributes required' }, { status: 400 });
  }

  // Only allow safe attribute keys.
  //
  // `pinned_apps` is a comma-separated list of app_ids the user pinned to the
  // left rail. It lives on the ACCOUNT rather than in localStorage on purpose:
  // the same person reaches this Panel from a laptop, a phone and Telegram,
  // and a dock that forgets itself on every new device is not a dock. The
  // value is written as a string like any other attribute; the client parses
  // and re-validates it against the apps the user actually has, so a stale id
  // (uninstalled app, revoked access) simply stops rendering.
  const ALLOWED_KEYS = ['timezone', 'assistant_name', 'assistant_enabled', 'pinned_apps'];
  const filtered: Record<string, string> = {};
  for (const key of ALLOWED_KEYS) {
    if (key in body) filtered[key] = String(body[key]);
  }
  if (Object.keys(filtered).length === 0) {
    return NextResponse.json({ error: 'No allowed attributes provided' }, { status: 400 });
  }

  const userId = await getImperalId(session);
  if (!userId) return NextResponse.json({ error: 'User not found' }, { status: 404 });

  const res = await gwPatch(`/v1/users/${userId}`, { attributes: filtered });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    return NextResponse.json(err, { status: res.status });
  }
  return NextResponse.json({ status: 'updated', attributes: filtered });
}
