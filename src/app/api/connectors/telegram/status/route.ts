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

  const res = await gwFetch('/v1/connectors/telegram/status', { method: 'GET' }, session.imperal_id);
  return new Response(await res.text(), {
    status: res.status,
    headers: { 'content-type': 'application/json' },
  });
}
