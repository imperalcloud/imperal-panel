"use client";

import { useEffect, useRef, useCallback, useState } from "react";

export interface StateChangedEvent {
  type: "state_changed";
  scope: string;
  id: string;
  action: string;
  actor: string;
  tenant_id: string;
  user_id: string;
  timestamp: string;
  data: Record<string, unknown>;
}

type EventHandler = (event: StateChangedEvent) => void;

const listeners = new Map<string, Set<EventHandler>>();
let eventSource: EventSource | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;
let reconnectDelay = 3000; // Start at 3s, exponential backoff
const MAX_RECONNECT_DELAY = 60000; // Max 60s between retries

type SSEConnectionStatus = 'connected' | 'reconnecting' | 'disconnected';
let connectionStatus: SSEConnectionStatus = 'disconnected';
const statusListeners = new Set<(status: SSEConnectionStatus) => void>();

// Tenant isolation: client-side defence in depth.
// Even though auth-gw now filters by ?user_id= (gateway filter) and the backend publish
// sites carry top-level user_id (server publish), the SSE proxy is still service-token
// authenticated upstream, a misconfigured proxy or a future regression would
// otherwise re-open the firehose silently. The client therefore drops events
// whose top-level user_id is set to a *different* user. Tenant-wide
// announcements with no user_id are still delivered.
//
// The current session id is set by <EventFilter userId={...}/> mounted from
// the (app) layout. A null value means "no filter applied" (defensive
// default for layouts that have not been migrated yet, they will continue
// to work, but defence-in-depth is off until the setter is called).
let currentSessionUserId: string | null = null;

export function setEventFilterUserId(imperalId: string | null): void {
  currentSessionUserId = imperalId && imperalId.length > 0 ? imperalId : null;
}

function setStatus(s: SSEConnectionStatus) {
  connectionStatus = s;
  statusListeners.forEach(fn => fn(s));
}

function getSSEUrl(): string {
  return "/api/events/stream";
}

function connect() {
  if (eventSource && (eventSource.readyState === EventSource.OPEN || eventSource.readyState === EventSource.CONNECTING)) return;
  if (typeof window === "undefined") return;

  const url = getSSEUrl();
  eventSource = new EventSource(url);
  setStatus('reconnecting');

  eventSource.onopen = () => {
    // Reset backoff on successful connection
    reconnectDelay = 3000;
    setStatus('connected');
  };

  eventSource.onmessage = (e) => {
    try {
      const event: StateChangedEvent = JSON.parse(e.data);
      if ((event as unknown as { type: string }).type === "connected") return;

      // tenant isolation: drop events addressed to a different user. We only filter when
      // BOTH the current session id is known AND the event has a non-empty
      // user_id, tenant-wide announcements (user_id == "") still pass.
      if (
        currentSessionUserId &&
        event.user_id &&
        event.user_id !== currentSessionUserId
      ) {
        return;
      }

      const scopeListeners = listeners.get(event.scope);
      if (scopeListeners) {
        scopeListeners.forEach((handler) => handler(event));
      }

      const allListeners = listeners.get("*");
      if (allListeners) {
        allListeners.forEach((handler) => handler(event));
      }
    } catch {
      // Ignore parse errors
    }
  };

  eventSource.onerror = () => {
    eventSource?.close();
    eventSource = null;
    setStatus('reconnecting');
    // Exponential backoff: 3s -> 6s -> 12s -> 24s -> 48s -> 60s (max)
    if (!reconnectTimer) {
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, reconnectDelay);
      reconnectDelay = Math.min(reconnectDelay * 2, MAX_RECONNECT_DELAY);
    }
  };
}

function disconnect() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  reconnectDelay = 3000;
  eventSource?.close();
  eventSource = null;
  setStatus('disconnected');
}

/**
 * Hook to subscribe to real-time SSE events by scope.
 */
export function useEvent(scope: string, handler: EventHandler) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  const stableHandler = useCallback((event: StateChangedEvent) => {
    handlerRef.current(event);
  }, []);

  useEffect(() => {
    if (!listeners.has(scope)) {
      listeners.set(scope, new Set());
    }
    listeners.get(scope)!.add(stableHandler);

    connect();

    return () => {
      listeners.get(scope)?.delete(stableHandler);
      let total = 0;
      listeners.forEach((s) => (total += s.size));
      if (total === 0) disconnect();
    };
  }, [scope, stableHandler]);
}

/**
 * Hook to track SSE connection status.
 */
export function useSSEStatus(): SSEConnectionStatus {
  const [status, setLocalStatus] = useState<SSEConnectionStatus>(connectionStatus);
  useEffect(() => {
    const handler = (s: SSEConnectionStatus) => setLocalStatus(s);
    statusListeners.add(handler);
    return () => { statusListeners.delete(handler); };
  }, []);
  return status;
}
