import { NextRequest, NextResponse } from 'next/server';
import { isValidProviderSlug, proxyByollmGateway, resolveActingUser } from '@/lib/byollm-proxy';

export const dynamic = 'force-dynamic';

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ provider: string }> },
) {
  const auth = await resolveActingUser();
  if (auth.error) return auth.error;

  const { provider } = await context.params;
  const slug = String(provider || '').trim().toLowerCase();
  if (!isValidProviderSlug(slug)) {
    return NextResponse.json({ error: 'Invalid provider identifier' }, { status: 400 });
  }

  return proxyByollmGateway(`/v1/me/llm/keys/${encodeURIComponent(slug)}`, auth.userId, {
    method: 'DELETE',
  });
}
