import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import { casesApiUrl } from "@/lib/endpoints";

const KEY = process.env.SHARELOCK_API_KEY || '';

function upstreamMessage(data: unknown): string {
  const d = data as { detail?: unknown; error?: unknown } | null;
  if (typeof d?.detail === 'string') return d.detail;
  if (typeof d?.error === 'string') return d.error;
  return 'Registration failed. Please check your invite code and try again.';
}

/**
 * Invite-gated Sharelock registration. Proxies to the Cases casesApiUrl() atomic
 * POST /auth/register (service-key gated): validates the invite, creates
 * the Sharelock user and, when the caller has an Imperal session, also
 * writes the unlock record (imperal_id passed through). Without a session
 * the account is created and the user signs in afterwards.
 * The panel session cookie is untouched.
 */
export async function POST(req: NextRequest) {
  if (!KEY) {
    return NextResponse.json({ error: 'Registration is not configured' }, { status: 503 });
  }

  const { invite_token, email, password, name } = await req.json();
  if (!invite_token?.trim() || !email?.trim() || !password) {
    return NextResponse.json({ error: 'Invite code, email and password are required' }, { status: 400 });
  }
  if (password.length < 10) {
    return NextResponse.json({ error: 'Password must be at least 10 characters' }, { status: 422 });
  }

  // Session is optional: with one, registration also unlocks Sharelock for
  // this imperal_id; without one, no auto-unlock happens.
  let imperalId: string | null = null;
  const session = await getSession();
  if (session) imperalId = await getImperalId(session);

  const body: Record<string, string> = {
    invite_token: invite_token.trim(),
    email: email.trim().toLowerCase(),
    password,
  };
  if (name?.trim()) body.name = name.trim();
  if (imperalId) body.imperal_id = imperalId;

  try {
    const res = await fetch(`${casesApiUrl()}/auth/register`, {
      method: 'POST',
      headers: { 'x-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null) as
      { ok?: boolean; unlocked?: boolean; agency_id?: string } | null;

    if (res.ok && data?.ok) {
      return NextResponse.json({
        success: true,
        unlocked: Boolean(data.unlocked),
        agency_id: data.agency_id,
      });
    }
    if (res.status === 422 || res.status === 409) {
      return NextResponse.json({ error: upstreamMessage(data) }, { status: res.status });
    }
    console.error('Sharelock register: upstream status', res.status);
    return NextResponse.json({ error: 'Registration failed. Please try again.' }, { status: 502 });
  } catch (e: any) {
    console.error('Sharelock register error:', e?.message);
    return NextResponse.json({ error: 'Registration failed. Please try again.' }, { status: 500 });
  }
}
