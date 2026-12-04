'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Conversation, ConversationListResponse, MessagesResponse, ThreadMessage } from './types';

// One place that knows how to talk to /api/conversations.
//
// The components stay dumb on purpose: every one of them re-implementing
// "fetch, then remember to re-fetch the list afterwards" is exactly how a
// UI ends up showing a thread the server already deleted.

interface RoomState {
  conversations: Conversation[];
  activeId: string | null;
  activeTerminalId: string | null;
  loading: boolean;
  error: string;
}

export function useConversations() {
  const [state, setState] = useState<RoomState>({
    conversations: [],
    activeId: null,
    activeTerminalId: null,
    loading: true,
    error: '',
  });

  // Guards against a slow first response landing AFTER a newer one and
  // overwriting it -- the classic list-flicker bug.
  const reqRef = useRef(0);

  const refresh = useCallback(async () => {
    const seq = ++reqRef.current;
    try {
      const res = await fetch('/api/conversations', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: ConversationListResponse = await res.json();
      if (seq !== reqRef.current) return; // a newer request already answered
      setState({
        conversations: data.conversations || [],
        activeId: data.active_id || null,
        activeTerminalId: data.active_terminal_id || null,
        loading: false,
        error: '',
      });
    } catch (err) {
      if (seq !== reqRef.current) return;
      setState((s) => ({
        ...s,
        loading: false,
        error: err instanceof Error ? err.message : 'could not load conversations',
      }));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const startNew = useCallback(
    async (title = '', primary_surface = 'web-panel'): Promise<string | null> => {
      try {
        const res = await fetch('/api/conversations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, primary_surface }),
        });
        if (!res.ok) return null;
        // The gateway answers {conversation, active_id}.
        const data: { conversation?: Conversation; active_id?: string } = await res.json();
        await refresh();
        return data.conversation?.id ?? data.active_id ?? null;
      } catch {
        return null;
      }
    },
    [refresh],
  );

  const activate = useCallback(
    async (id: string) => {
      try {
        const res = await fetch(`/api/conversations/${encodeURIComponent(id)}/activate`, {
          method: 'POST',
        });
        await refresh();
        return res.ok;
      } catch {
        return false;
      }
    },
    [refresh],
  );

  const rename = useCallback(
    async (id: string, title: string) => {
      const res = await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      await refresh();
      return res.ok;
    },
    [refresh],
  );

  const setPinned = useCallback(
    async (id: string, pinned: boolean) => {
      const res = await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinned }),
      });
      await refresh();
      return res.ok;
    },
    [refresh],
  );

  // A delete that did not happen must never look like one that did: the gateway's refusal
  // (or a 409 naming what was left behind) is thrown, and the dialog shows it.
  const remove = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/conversations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      await refresh();
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const detail = body?.detail;
        const why = typeof detail === 'string' ? detail
          : detail?.error ? `${detail.error}: ${JSON.stringify(detail.left ?? {})}`
          : body?.error || `HTTP ${res.status}`;
        throw new Error(`The conversation was not deleted — ${why}`);
      }
    },
    [refresh],
  );

  const steerTerminal = useCallback(
    async (id: string, text: string) => {
      try {
        const res = await fetch(`/api/conversations/${encodeURIComponent(id)}/steer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        });
        await refresh();
        return res.ok;
      } catch {
        return false;
      }
    },
    [refresh],
  );

  return { ...state, refresh, startNew, activate, steerTerminal, rename, setPinned, remove };
}

// Memory & session cache for fast switching between threads without re-fetching
const messageCache = new Map<string, { messages: ThreadMessage[]; hasMore: boolean; nextBeforeSeq: number | null }>();

// Reading one thread is separate state: loads directly from Vault/storage via API
// with support for infinite pagination upwards (loadOlder).
export function useThreadMessages(conversationId: string | null) {
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextBeforeSeq, setNextBeforeSeq] = useState<number | null>(null);
  const [error, setError] = useState('');
  const reqRef = useRef(0);

  useEffect(() => {
    if (!conversationId) {
      setMessages([]);
      setHasMore(false);
      setNextBeforeSeq(null);
      setError('');
      return;
    }

    // Check cache first for instant UI response
    const cached = messageCache.get(conversationId);
    if (cached) {
      setMessages(cached.messages);
      setHasMore(cached.hasMore);
      setNextBeforeSeq(cached.nextBeforeSeq);
    }

    const seq = ++reqRef.current;
    if (!cached) {
      setLoading(true);
    }
    setError('');

    fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages?limit=100`, {
      cache: 'no-store',
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<MessagesResponse>;
      })
      .then((data) => {
        if (seq !== reqRef.current) return;
        const msgs = data.messages || [];
        const more = Boolean(data.has_more);
        const beforeSeq = data.next_before_seq ?? (msgs.length > 0 && typeof msgs[0].seq === 'number' && msgs[0].seq > 1 ? msgs[0].seq : null);
        
        setMessages(msgs);
        setHasMore(more);
        setNextBeforeSeq(beforeSeq);
        setLoading(false);

        // Update client cache
        messageCache.set(conversationId, {
          messages: msgs,
          hasMore: more,
          nextBeforeSeq: beforeSeq,
        });
      })
      .catch((err) => {
        if (seq !== reqRef.current) return;
        setError(err instanceof Error ? err.message : 'could not load this thread');
        setLoading(false);
      });
  }, [conversationId]);

  const loadOlder = useCallback(async () => {
    if (!conversationId || !hasMore || loadingOlder || !nextBeforeSeq) return;
    setLoadingOlder(true);
    try {
      const res = await fetch(
        `/api/conversations/${encodeURIComponent(conversationId)}/messages?limit=100&before_seq=${nextBeforeSeq}`,
        { cache: 'no-store' }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: MessagesResponse = await res.json();
      const olderMsgs = data.messages || [];
      const more = Boolean(data.has_more);
      const newBeforeSeq = data.next_before_seq ?? (olderMsgs.length > 0 && typeof olderMsgs[0].seq === 'number' && olderMsgs[0].seq > 1 ? olderMsgs[0].seq : null);

      setMessages((prev) => {
        // Prepend older messages avoiding duplicates by id or seq
        const existingIds = new Set(prev.map((m) => m.id || `${m.seq}-${m.ts}`));
        const filteredOlder = olderMsgs.filter((m) => !existingIds.has(m.id || `${m.seq}-${m.ts}`));
        const combined = [...filteredOlder, ...prev];

        // Update client cache
        messageCache.set(conversationId, {
          messages: combined,
          hasMore: more,
          nextBeforeSeq: newBeforeSeq,
        });
        return combined;
      });

      setHasMore(more);
      setNextBeforeSeq(newBeforeSeq);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'could not load older messages');
    } finally {
      setLoadingOlder(false);
    }
  }, [conversationId, hasMore, loadingOlder, nextBeforeSeq]);

  return { messages, loading, loadingOlder, hasMore, error, loadOlder };
}
