import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from '@/lib/endpoints';

const AUTH_GW_TOKEN =
  process.env.AUTH_GATEWAY_SERVICE_TOKEN || process.env.IMPERAL_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

// The person's boards of the Agents room: which agents stand on which board,
// the pairs among them, the names they gave. Kept in their vault by the
// backend; this route only carries the document and passes the gateway's
// answer through -- including 409 (another tab saved first) and 422 (the
// backend's reason), which the room shows as they are.

async function boardsUrl(): Promise<string | null> {
  const session = await getSession();
  if (!session) return null;
  const userId = session.imperal_id || session.uid;
  return `${gatewayUrl()}/v1/internal/agents/${encodeURIComponent(userId)}/boards`;
}

async function pass(res: Response) {
  const body = await res.json().catch(() => ({}));
  return NextResponse.json(body, { status: res.status });
}

export async function GET() {
  const url = await boardsUrl();
  if (!url) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    return await pass(await fetch(url, { headers: { 'X-Service-Token': AUTH_GW_TOKEN }, cache: 'no-store' }));
  } catch (err) {
    console.error('[api/agents/boards] read failed:', err);
    return NextResponse.json({ error: 'Gateway unreachable' }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  const url = await boardsUrl();
  if (!url) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }
  try {
    return await pass(
      await fetch(url, {
        method: 'PUT',
        headers: { 'X-Service-Token': AUTH_GW_TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
      }),
    );
  } catch (err) {
    console.error('[api/agents/boards] save failed:', err);
    return NextResponse.json({ error: 'Gateway unreachable' }, { status: 503 });
  }
}
