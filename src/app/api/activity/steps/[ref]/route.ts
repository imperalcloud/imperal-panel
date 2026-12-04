import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ ref: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const userId = (session as any).imperal_id || (session as any).uid || '';
  const { ref } = await params;
  // Cheap local grammar gate; the gateway re-validates authoritatively.
  if (!/^[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+:[A-Za-z0-9_.-]+$/.test(ref)) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  try {
    const res = await fetch(`${gatewayUrl()}/v1/activity/steps/${encodeURIComponent(ref)}`, {
      headers: { 'X-Service-Token': TOKEN, 'X-Acting-User': userId },
      cache: 'no-store',
    });
    if (!res.ok) return NextResponse.json({ error: 'not_found' }, { status: res.status });
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 502 });
  }
}
