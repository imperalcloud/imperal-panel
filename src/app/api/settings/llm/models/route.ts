import { NextRequest } from 'next/server';
import { proxyByollmGateway, resolveActingUser } from '@/lib/byollm-proxy';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await resolveActingUser();
  if (auth.error) return auth.error;

  const params = new URLSearchParams();
  const provider = req.nextUrl.searchParams.get('provider')?.trim();
  const slot = req.nextUrl.searchParams.get('slot')?.trim();
  const refresh = req.nextUrl.searchParams.get('refresh')?.trim();
  if (provider) params.set('provider', provider);
  if (slot) params.set('slot', slot);
  if (refresh === '1' || refresh === 'true') params.set('refresh', '1');

  const qs = params.toString();
  return proxyByollmGateway(`/v1/me/llm/models${qs ? `?${qs}` : ''}`, auth.userId, {
    method: 'GET',
    signal: AbortSignal.timeout(20000),
  });
}
