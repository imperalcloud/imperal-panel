import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

// Panel BFF: list the signed-in user's active gateway sessions. gwFetch adds the
// service-token + X-Acting-User; X-Current-Session lets the gateway flag this
// browser's own row as current.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const headers: Record<string, string> = {};
  if (session.imperal_session_id) headers['X-Current-Session'] = session.imperal_session_id;
  const res = await gwFetch('/v1/auth/sessions', { headers }, session.imperal_id);
  if (!res.ok) return NextResponse.json({ error: 'failed to load sessions' }, { status: 502 });
  return NextResponse.json(await res.json());
}
