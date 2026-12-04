import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

// Panel BFF: "sign out other sessions". X-Current-Session identifies the browser
// row to KEEP; everything else (incl. legacy CLI tokens) is revoked gateway-side.
export async function POST() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const headers: Record<string, string> = {};
  if (session.imperal_session_id) headers['X-Current-Session'] = session.imperal_session_id;
  const res = await gwFetch('/v1/auth/sessions/revoke-others', { method: 'POST', headers }, session.imperal_id);
  if (!res.ok) return NextResponse.json({ error: 'could not sign out other sessions' }, { status: 502 });
  return NextResponse.json(await res.json());
}
