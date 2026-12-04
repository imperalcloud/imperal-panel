import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from '@/lib/endpoints';

const AUTH_GW_TOKEN =
  process.env.AUTH_GATEWAY_SERVICE_TOKEN || process.env.IMPERAL_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

// Acting on one agent from the Agents room: write to it, stop it, or switch
// whether the panel may control its terminal tab at all.
//
// Nothing new is invented here. Writing and stopping are the gateway's
// coding-remote routes -- the same ones Telegram uses -- and they let the
// panel in only when the TAB allows it. The gateway's answer is passed
// through as it is, so the room can say exactly what happened: sent, queued
// for a terminal that is idle, or refused and why.

const TEXT_MAX = 8000;

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.imperal_id || session.uid;

  let body: { id?: unknown; action?: unknown; text?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }
  const id = typeof body.id === 'string' ? body.id : '';
  const action = typeof body.action === 'string' ? body.action : '';
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!id || id.length > 200) return NextResponse.json({ error: 'No agent named' }, { status: 400 });

  const base = `${gatewayUrl()}/v1/internal`;
  const user = encodeURIComponent(userId);
  let url: string;
  let payload: Record<string, unknown>;
  if (action === 'send') {
    if (!text) return NextResponse.json({ error: 'Nothing to send' }, { status: 400 });
    if (text.length > TEXT_MAX) return NextResponse.json({ error: `At most ${TEXT_MAX} characters` }, { status: 400 });
    url = `${base}/coding-remote/${user}/steer`;
    payload = { text, surface: 'web-panel', session_id: id };
  } else if (action === 'stop') {
    url = `${base}/coding-remote/${user}/stop`;
    payload = { session_id: id, surface: 'web-panel' };
  } else if (action === 'allow' || action === 'deny') {
    url = `${base}/agents/${user}/control`;
    payload = { session_id: id, allow: action === 'allow' };
  } else {
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'X-Service-Token': AUTH_GW_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    console.error('[api/agents/act] failed:', err);
    return NextResponse.json({ error: 'Gateway unreachable' }, { status: 503 });
  }
}
