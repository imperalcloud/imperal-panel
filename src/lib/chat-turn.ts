/**
 * A panel chat turn, through the gateway (stage B3).
 *
 * The conversation lives in the Tenant Vault and is reached only through the
 * gateway: /v1/chat/send records the user's words and the reply placeholder in
 * the user's active conversation and wakes the backend (the one entry every
 * surface uses); reads come back through the gateway's owner-scoped views.
 * The panel keeps no transcript of its own and talks to no Registry.
 */
import { NextResponse } from 'next/server';
import { gwFetch } from '@/lib/auth-gateway';
import { checkActionQuota, quotaErrorMessage } from '@/lib/action-quota';

export const NO_CACHE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'Pragma': 'no-cache',
  'Expires': '0',
} as const;

/** The acting user every gateway call is made for. */
export function actingId(session: any): string {
  return String(session.imperal_id || session.user_id);
}

/** Send one turn (optionally an app's: `extId`) and answer with its ids. */
export async function sendChatTurn(session: any, content: unknown, context: any, extId?: string) {
  if (!content || typeof content !== 'string') {
    return NextResponse.json({ error: 'content required' }, { status: 400, headers: NO_CACHE_HEADERS });
  }
  const userId = actingId(session);
  // Monthly action-quota gate, verdict from the gateway (ONE resolver).
  const quota = await checkActionQuota(userId);
  if (quota.allowed === false) {
    return NextResponse.json(
      { error: quotaErrorMessage(quota), code: 'action_limit_reached',
        used: quota.used, limit: quota.limit, month: quota.month },
      { status: 402, headers: NO_CACHE_HEADERS },
    );
  }
  const attachments = Array.isArray(context?.attachments) ? context.attachments : [];
  try {
    const res = await gwFetch('/v1/chat/send', {
      method: 'POST',
      body: JSON.stringify({ text: content, surface: 'web-panel', ...(extId ? { ext_id: extId } : {}), attachments }),
    }, userId);
    if (!res.ok) {
      const err = await res.text();
      return NextResponse.json({ error: `Send failed: ${err}` }, { status: res.status, headers: NO_CACHE_HEADERS });
    }
    const ids = await res.json();
    return NextResponse.json(
      { message_id: ids.message_id, assistant_message_id: ids.assistant_message_id, status: 'processing' },
      { headers: NO_CACHE_HEADERS },
    );
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502, headers: NO_CACHE_HEADERS });
  }
}

/** Read one of the gateway's owner-scoped conversation views as a plain list. */
export async function readChatView(path: string, userId: string, pick: (body: any) => unknown[]) {
  try {
    const res = await gwFetch(path, {}, userId);
    if (!res.ok) return NextResponse.json([], { headers: NO_CACHE_HEADERS });
    return NextResponse.json(pick(await res.json()), { headers: NO_CACHE_HEADERS });
  } catch {
    return NextResponse.json([], { headers: NO_CACHE_HEADERS });
  }
}
