import { NextRequest } from 'next/server';
import { proxyByollmGateway, resolveActingUser } from '@/lib/byollm-proxy';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const auth = await resolveActingUser();
  if (auth.error) return auth.error;

  let body: Record<string, unknown> = {};
  try {
    const parsed = await req.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    body = {};
  }

  return proxyByollmGateway('/v1/me/llm/oauth/openrouter/start', auth.userId, {
    method: 'POST',
    body: JSON.stringify({
      callback_url: typeof body.callback_url === 'string' ? body.callback_url : undefined,
      surface: 'panel',
    }),
  });
}
