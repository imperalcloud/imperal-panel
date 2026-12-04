import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

// Speech is made on demand: the gateway rewrites the answer for speaking and
// the provider synthesizes it. Measured 2026-11-22 for ONE sentence: 5.1 s
// warm, 10.9 s cold (Gemini voice through OpenRouter); a long answer takes
// longer. The gateway default of 12 s cut every first play, so this route
// brings its own deadline, like the other long-running callers of gwFetch.
const SPEAK_TIMEOUT_MS = 60_000;

export async function POST(req: Request): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }

  const body = await req.text();
  let res: Response;
  try {
    res = await gwFetch(
      '/v1/voice/speak',
      { method: 'POST', body, signal: AbortSignal.timeout(SPEAK_TIMEOUT_MS) },
      session.imperal_id,
    );
  } catch (err) {
    const name = (err as { name?: string })?.name;
    const timedOut = name === 'TimeoutError' || name === 'AbortError';
    console.warn('[voice/speak] gateway %s', timedOut ? `did not answer within ${SPEAK_TIMEOUT_MS}ms` : `failed: ${name}`);
    return new Response(JSON.stringify({ error: timedOut ? 'speech timed out' : 'speech unavailable' }), {
      status: timedOut ? 504 : 502,
      headers: { 'content-type': 'application/json' },
    });
  }

  // Response is binary mp3, stream it back, do NOT call .json()
  return new Response(res.body, {
    status: res.status,
    headers: { 'content-type': res.headers.get('content-type') || 'audio/mpeg' },
  });
}
