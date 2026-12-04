import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import { gwFetch, GatewayTimeoutError } from '@/lib/auth-gateway';

const VALID_PROVIDER_RE = /^[a-z][a-z0-9_]{1,31}$/;

export function isValidProviderSlug(provider: string): boolean {
  return VALID_PROVIDER_RE.test(provider);
}

export async function resolveActingUser(): Promise<
  { userId: string; error?: never } | { userId?: never; error: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return { error: NextResponse.json({ error: 'unauthorized' }, { status: 401 }) };
  }
  const userId = await getImperalId(session);
  if (!userId) {
    return { error: NextResponse.json({ error: 'user not found' }, { status: 404 }) };
  }
  return { userId };
}

export async function proxyByollmGateway(
  path: string,
  userId: string,
  options: RequestInit = {},
): Promise<NextResponse> {
  try {
    const res = await gwFetch(path, options, userId);
    const text = await res.text();
    let payload: unknown = {};
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { error: res.ok ? 'ok' : text.slice(0, 300) };
      }
    }
    return NextResponse.json(payload, { status: res.status });
  } catch (err) {
    if (err instanceof GatewayTimeoutError) {
      return NextResponse.json(
        {
          error: 'Request timed out while contacting the API gateway. Please try again.',
          error_code: 'GATEWAY_TIMEOUT',
        },
        { status: 504 },
      );
    }
    return NextResponse.json(
      {
        error: 'Unable to reach the API gateway right now.',
        error_code: 'GATEWAY_UNAVAILABLE',
      },
      { status: 502 },
    );
  }
}
