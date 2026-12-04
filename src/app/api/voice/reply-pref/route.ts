import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

export async function GET(): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }
  const res = await gwFetch('/v1/voice/reply-pref', { method: 'GET' }, session.imperal_id);
  return new Response(await res.text(), {
    status: res.status,
    headers: { 'content-type': 'application/json' },
  });
}

export async function PUT(req: Request): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }
  const body = await req.text();
  const res = await gwFetch(
    '/v1/voice/reply-pref',
    { method: 'PUT', body, headers: { 'Content-Type': 'application/json' } },
    session.imperal_id,
  );
  return new Response(await res.text(), {
    status: res.status,
    headers: { 'content-type': 'application/json' },
  });
}
