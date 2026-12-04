'use client';

import { useEffect } from 'react';
import { setEventFilterUserId } from '@/lib/use-events';

/**
 * EventFilter, client-side guard that pins the SSE event filter to the
 * authenticated user's imperal_id. Mounted once at the (app) layout level.
 *
 * Federal tenant isolation (2026-04-25, tenant isolation):
 * use-events.ts drops events whose top-level user_id does not match the
 * value set here. This is defence in depth, auth-gw also filters via
 * ?user_id= on the SSE stream URL, but a regression at the proxy layer
 * would otherwise silently re-open the firehose. The filter is no-op
 * until this component runs, so unauthenticated / pre-mount delivery
 * fails open (legacy behaviour) and post-mount fails closed.
 */
export function EventFilter({ userId }: { userId: string }) {
  useEffect(() => {
    setEventFilterUserId(userId || null);
    return () => {
      setEventFilterUserId(null);
    };
  }, [userId]);
  return null;
}
