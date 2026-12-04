'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { newMessageId } from '@/lib/message-id';

import ChatMessageComponent from './ChatMessage';
import ChatWelcome from './ChatWelcome';
import ChatInput from './ChatInput';
import type { ChatInputHandle } from './ChatInput';
import type { ReadyAttachment } from './AttachFileButton';
import TypingIndicator from './TypingIndicator';
import DayDivider from './DayDivider';
import ScrollAnchor from './ScrollAnchor';
import { ChatMessage, MESSAGE_GROUP_THRESHOLD_MS } from './types';
import { useEvent } from '@/lib/use-events';
import { useChatContext } from '@/hooks/use-chat-context';
import { loadVoicePrefs, saveVoicePrefs } from '@/lib/voice-prefs';
import { useChatStream } from '@/hooks/use-chat-stream';
import { setTurnActivity, resetTurnActivity } from '@/lib/turn-activity';

// Feature flag: enable per-message Redis-stream SSE delivery.
// Controlled by NEXT_PUBLIC_CHAT_STREAM_ENABLED=true.
// When false (default), the existing poll-based path is used unchanged.
const STREAMING_ENABLED = process.env.NEXT_PUBLIC_CHAT_STREAM_ENABLED === 'true';

interface Props {
  userId: string;
  userEmail: string;
  userRole?: string;
  displayName?: string;
  assistantName?: string;
  timezone?: string;
  /** External ref -- call sendRef.current("text") to inject and auto-send a message */
  sendRef?: React.MutableRefObject<((text: string) => void) | null>;
  /** When set, render a per-extension chat (/ext/[extId]) using the app-scoped message API. */
  appId?: string;
}

function isDifferentDay(a: string | undefined, b: string | undefined, tz: string): boolean {
  if (!a || !b) return false;
  try {
    const fmt = (d: string) => new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));
    return fmt(a) !== fmt(b);
  } catch {
    return false;
  }
}

function getGroupPosition(
  messages: ChatMessage[],
  index: number,
): { position: 'first' | 'middle' | 'last' | 'single'; showAvatar: boolean; showTimestamp: boolean } {
  const msg = messages[index];
  const prev = index > 0 ? messages[index - 1] : null;
  const next = index < messages.length - 1 ? messages[index + 1] : null;

  const sameRolePrev = prev && prev.role === msg.role;
  const sameRoleNext = next && next.role === msg.role;

  const closeTimePrev = sameRolePrev && prev.ts && msg.ts
    ? Math.abs(new Date(msg.ts).getTime() - new Date(prev.ts).getTime()) < MESSAGE_GROUP_THRESHOLD_MS
    : false;
  const closeTimeNext = sameRoleNext && next.ts && msg.ts
    ? Math.abs(new Date(next.ts).getTime() - new Date(msg.ts).getTime()) < MESSAGE_GROUP_THRESHOLD_MS
    : false;

  const groupedWithPrev = sameRolePrev && closeTimePrev;
  const groupedWithNext = sameRoleNext && closeTimeNext;

  let position: 'first' | 'middle' | 'last' | 'single';
  if (groupedWithPrev && groupedWithNext) position = 'middle';
  else if (groupedWithPrev && !groupedWithNext) position = 'last';
  else if (!groupedWithPrev && groupedWithNext) position = 'first';
  else position = 'single';

  const isLast = position === 'last' || position === 'single';
  return { position, showAvatar: isLast, showTimestamp: isLast };
}

export default function ChatClient({ userId, userEmail, userRole, displayName, assistantName = '', timezone = '', sendRef, appId }: Props) {
  const chatCtx = useChatContext();
  // Per-extension chat routes to the app-scoped message API; hub chat keeps the assistant API.
  const endpoint = appId ? `/api/ext/${appId}/messages` : '/api/assistant/messages';


  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currentStatus, setCurrentStatus] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<ChatInputHandle>(null);

  // Always land on the latest message. scrollTop=scrollHeight is more reliable
  // than scrollIntoView; the short rAF loop re-pins for a few renders so async
  // height growth (markdown / images) on long conversations still ends at the
  // very bottom.
  const stickRafRef = useRef<number | null>(null);
  const stickToBottom = useCallback(() => {
    if (stickRafRef.current != null) cancelAnimationFrame(stickRafRef.current);
    let frames = 0;
    const pin = () => {
      const c = scrollContainerRef.current;
      if (c) c.scrollTop = c.scrollHeight;
      if (++frames < 8) stickRafRef.current = requestAnimationFrame(pin);
    };
    pin();
  }, []);
  // Debounce counter for null status -- only clear after 3 consecutive nulls
  const nullStatusCountRef = useRef(0);
  const NULL_DEBOUNCE_THRESHOLD = 3;
  const lastActivityRef = useRef(Date.now());
  const timeoutCheckRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const INACTIVITY_TIMEOUT_MS = 120000; // 2min of silence = timeout (chains send status updates every step)
  const MAX_POLL_TIMEOUT_MS = 300000;  // 5 min absolute max (matches backend _TOOL_TIMEOUT)

  // SSE streaming state: tracks which assistant message is being streamed.
  // null = no active stream (either STREAMING_ENABLED=false or not yet sent).
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);

  // Tracks the id of the assistant message whose stream JUST completed this session.
  // Passed as autoPlay=true to VoiceMessagePlayer for that single message only.
  // History messages (loaded on mount) never set this → no auto-play on reload.
  const [justCompletedId, setJustCompletedId] = useState<string | null>(null);

  // Mirror the server-persisted "Webbee replies with voice" preference into the
  // local voice-prefs the player reads, so autoplay reflects it on every device.
  useEffect(() => {
    fetch('/api/voice/reply-pref')
      .then(r => r.ok ? r.json() : null)
      .then((d: { reply_mode?: string } | null) => {
        if (!d) return;
        const on = d.reply_mode === 'on';
        const prev = loadVoicePrefs();
        saveVoicePrefs({ ...prev, enabled: on, autoplay: on });
      })
      .catch(() => {});
  }, []);
  const stream = useChatStream(STREAMING_ENABLED ? streamingMsgId : null);

  // Resolve assistantName and timezone from localStorage cache if not provided by props
  const [resolvedName, setResolvedName] = useState(assistantName || 'Webbee');
  const [resolvedAvatar, setResolvedAvatar] = useState(() => {
    if (typeof window === 'undefined') return '';
    try { return localStorage.getItem('imperal:assistant:avatar') || ''; } catch { return ''; }
  });
  const [resolvedTz, setResolvedTz] = useState(timezone || 'UTC');

  // Route-aware effective name/avatar: persona API override takes priority,
  // falling back to route-derived context, then props default.
  const effectiveName = (resolvedName && resolvedName !== 'Webbee')
    ? resolvedName
    : (chatCtx.assistantName !== 'Webbee' ? chatCtx.assistantName : (resolvedName || 'Webbee'));
  const effectiveAvatar = resolvedAvatar || chatCtx.avatar;

  useEffect(() => {
    // If props already have real values, use them
    if (assistantName && assistantName !== 'Imperal Cloud') {
      setResolvedName(assistantName);
    }
    if (timezone && timezone !== 'UTC') {
      setResolvedTz(timezone);
    }
    // Read from GlobalNav localStorage cache for instant hydration
    try {
      const navRaw = localStorage.getItem('imperal:nav:data');
      if (navRaw) {
        const nav = JSON.parse(navRaw);
        if (!assistantName && nav.assistantName) setResolvedName(nav.assistantName);
        if (!timezone && nav.timezone) setResolvedTz(nav.timezone);
      }
      // Also check SystemClock timezone cache
      const tzCached = localStorage.getItem('imperal:user:timezone');
      if (!timezone && tzCached) setResolvedTz(tzCached);
    } catch {}
  }, [assistantName, timezone]);

  // Consolidated mount init: load assistant identity + history in one pass.
  // @chat slot keeps this component mounted across route changes, runs once only.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch('/api/platform/assistant').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch(endpoint, { cache: 'no-store' }).then(r => r.ok ? r.json() : []).catch(() => []),
    ]).then(([persona, history]) => {
      if (cancelled) return;
      if (persona) {
        if (persona.name) setResolvedName(persona.name);
        if (persona.avatar) {
          setResolvedAvatar(persona.avatar);
          try { localStorage.setItem('imperal:assistant:avatar', persona.avatar); } catch {}
        }
        if (persona.timezone) setResolvedTz(persona.timezone);
      }
      if (Array.isArray(history)) {
        const visible = history.filter((m: ChatMessage) => m.status !== 'processing' || m.content);
        setMessages(visible);

        // Auto-reconnect in-flight streaming turns on page reload / navigation
        // Defensive: ignore stale zombie turns (> 2 minutes old) to prevent permanent 'Thinking...' state
        const MAX_IN_FLIGHT_AGE_MS = 120_000;
        const now = Date.now();
        const inFlight = history.find((m: ChatMessage) => {
          if (m.role !== 'assistant' || m.status !== 'processing' || !m.id) return false;
          if (!m.ts) return true;
          const age = now - new Date(m.ts).getTime();
          return age >= 0 && age < MAX_IN_FLIGHT_AGE_MS;
        });
        if (inFlight && inFlight.id && STREAMING_ENABLED) {
          const inFlightId = String(inFlight.id);
          setStreamingMsgId(inFlightId);
          setSending(true);
          setCurrentStatus(inFlight.status_text || 'Thinking...');
          setTurnActivity({ active: true, steps: inFlight.steps || [], phase: null });
        }
      }
      setLoading(false);
      setReady(true);
    }).catch(() => {
      // Defensive: if .then callback throws, don't leave spinner hung.
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Mount-once, @chat slot keeps this mounted across route changes.

  // Re-fetch messages when confirmation is resolved or conversation is reloaded/switched
  useEffect(() => {
    const handler = () => {
      fetch(endpoint, { cache: 'no-store' })
        .then(r => r.ok ? r.json() : null)
        .then((msgs: ChatMessage[] | null) => {
          if (msgs) {
            const visible = msgs.filter((m: ChatMessage) => m.status !== 'processing' || m.content);
            setMessages(visible);
            stickToBottom();
          }
        })
        .catch(() => {});
    };
    window.addEventListener('imperal:confirmation-resolved', handler);
    window.addEventListener('imperal:chat-reload', handler);
    return () => {
      window.removeEventListener('imperal:confirmation-resolved', handler);
      window.removeEventListener('imperal:chat-reload', handler);
    };
  }, [endpoint, stickToBottom]);

  // SSE: re-fetch messages when a background task delivers its result to chat
  useEvent('hub', (event) => {
    if (event.action === 'background_task_delivered' || event.action === 'message_delivered' || event.action === 'chat_inject_delivered') {
      fetch(endpoint, { cache: 'no-store' })
        .then(r => r.ok ? r.json() : null)
        .then((msgs: ChatMessage[] | null) => {
          if (msgs) {
            const visible = msgs.filter((m: ChatMessage) => m.status !== 'processing' || m.content);
            setMessages(visible);
          }
        })
        .catch(() => {});
    }
  });

  // Merge stream state into the messages array for the active streaming assistant message.
  // Covers: token-by-token text, tool_call/tool_result tracking, final done (incl. no-LLM path).
  //
  // Guard: only overwrite message content while the stream has actually produced
  // payload (text, tool calls) or reached a terminal state. Without this guard,
  // a still-empty 'connecting' stream would clobber content that hub SSE
  // (message_delivered) already fetched from Redis history.
  useEffect(() => {
    if (!streamingMsgId) return;
    const hasStreamPayload =
      stream.text.length > 0 ||
      stream.status === 'done' ||
      stream.status === 'error' ||
      stream.toolCalls.length > 0;
    if (hasStreamPayload) {
      setMessages((prev) =>
        prev.map((m) => {
          if (String(m.id) !== streamingMsgId) return m;
          return {
            ...m,
            content: stream.text || m.content || '',
            status: stream.status === 'done' ? 'done' : stream.status === 'error' ? 'failed' : 'processing',
            _action_meta: stream.actionMeta ?? (m as any)._action_meta,
            steps: (stream.actionMeta as any)?.steps ?? m.steps,
            type: stream.type ?? m.type,
          } as ChatMessage;
        })
      );
    }
    if (stream.status === 'done' || stream.status === 'error') {
      if (stream.status === 'done' && streamingMsgId) {
        setJustCompletedId(streamingMsgId);
      }
      setStreamingMsgId(null);
      setSending(false);
      setCurrentStatus(null);
      resetTurnActivity();
      // Post-stream sync: pull authoritative Redis record so fields the
      // 'done' event doesn't carry (type=function_call, task_id, app_id,
      // confirmation_id, message_preview, actions, ui, etc.) appear without
      // a page reload. Without this the function-call badge, task cards,
      // and declarative UI blocks only show up after F5.
      fetch(endpoint, { cache: 'no-store' })
        .then(r => r.ok ? r.json() : null)
        .then((msgs: ChatMessage[] | null) => {
          if (msgs) {
            const visible = msgs.filter((m: ChatMessage) => m.status !== 'processing' || m.content);
            setMessages(visible);
          }
        })
        .catch(() => {});
    }
  }, [stream.text, stream.status, stream.actionMeta, stream.toolCalls, streamingMsgId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Mirror the live stream state into the shared turn-activity store so the
  // global grid spinner (and, later, the sidebar) reflect this foreground turn.
  useEffect(() => {
    if (!streamingMsgId) return;
    setTurnActivity({ active: true, steps: stream.toolCalls, phase: stream.phase, progressText: stream.progressText });
  }, [streamingMsgId, stream.toolCalls, stream.phase, stream.progressText]);

  // Graceful fallback: if stream errors with retryable=true, re-fetch history from API.
  useEffect(() => {
    if (stream.status === 'error' && stream.error?.retryable && streamingMsgId) {
      fetch(endpoint, { cache: 'no-store' })
        .then(r => r.ok ? r.json() : [])
        .then((h) => { if (Array.isArray(h)) setMessages(h); })
        .catch(() => {})
        .finally(() => { setSending(false); });
      setStreamingMsgId(null);
    }
  }, [stream.status, stream.error, streamingMsgId]); // eslint-disable-line react-hooks/exhaustive-deps

  // After messages load -> jump to the latest message, then reveal.
  useEffect(() => {
    if (loading) return;
    stickToBottom();
    requestAnimationFrame(() => setReady(true));
  }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Snap to the bottom whenever the chat becomes visible, covers tab reveal,
  // page navigation (the portaled global chat host passes through the 0-size
  // fallback on a claim-move → clientHeight 0→positive), and display toggles.
  // Only the became-visible transition snaps, so a user who scrolled up while
  // actively viewing is left alone.
  useEffect(() => {
    const onReveal = () => stickToBottom();
    window.addEventListener('imperal:chat-reveal', onReveal);
    const el = scrollContainerRef.current;
    let ro: ResizeObserver | undefined;
    if (el && typeof ResizeObserver !== 'undefined') {
      const VIS = 8;
      let prevH = el.clientHeight;
      ro = new ResizeObserver(() => {
        const h = el.clientHeight;
        if (h > VIS && prevH <= VIS) stickToBottom();
        prevH = h;
      });
      ro.observe(el);
    }
    return () => { ro?.disconnect(); window.removeEventListener('imperal:chat-reveal', onReveal); };
  }, [stickToBottom]);

  const sendMessage = useCallback(async (directText?: string, attachments?: ReadyAttachment[]) => {
    const text = (directText || inputRef.current?.getValue() || '').trim();

    if (!text || sending) return;
    // Clear the input immediately
    inputRef.current?.setValue('');
    setSending(true);
    setTurnActivity({ active: true, steps: [], phase: null });
    setCurrentStatus('Thinking...');
    nullStatusCountRef.current = 0;
    lastActivityRef.current = Date.now();

    const tempUser = newMessageId();
    const tempAssistant = newMessageId();
    const now = new Date().toISOString();

    setMessages(prev => [
      ...prev,
      { id: tempUser, role: 'user', content: text, status: 'sent', ts: now, attachments: attachments || [] },
      { id: tempAssistant, role: 'assistant', content: '', status: 'processing', ts: now },
    ]);

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content: text,
          context: {
            user_email: userEmail,
            user_role: userRole,
            display_name: displayName,
            ...(attachments && attachments.length ? { attachments } : {}),
          },
        }),
      });
      if (!res.ok) {
        let _errMsg = '';
        try { _errMsg = (await res.json())?.error || ''; } catch { /* non-JSON */ }
        throw new Error(_errMsg || `${res.status}`);
      }
      const data = await res.json();
      const { assistant_message_id: expectedId } = data;

      // When streaming is enabled, subscribe to the per-message Redis stream.
      // The stream hook will update messages via the useEffect above.
      // Polling path is bypassed for streaming turns.
      if (STREAMING_ENABLED && data?.assistant_message_id != null) {
        setStreamingMsgId(String(data.assistant_message_id));
        // Replace temp id with real assistant message id immediately
        setMessages(prev => prev.map(m =>
          m.id === tempAssistant
            ? { ...m, id: data.assistant_message_id }
            : m
        ));
        return; // skip poll-based path
      }

      const poll = setInterval(async () => {
        try {
          const r = await fetch(endpoint, { cache: 'no-store' });
          if (!r.ok) return;
          const msgs: ChatMessage[] = await r.json();
          const target = msgs.find((m: ChatMessage) => m.id === expectedId && m.role === 'assistant');

          if (target) {
            // Status text handling with debounce
            if (target.status === 'processing') {
              if (target.status_text) {
                // Got real status -- reset null counter, show it, mark activity
                nullStatusCountRef.current = 0;
                lastActivityRef.current = Date.now();
                setCurrentStatus(target.status_text);
              } else {
                // Null status_text -- only clear after N consecutive nulls
                nullStatusCountRef.current++;
                if (nullStatusCountRef.current >= NULL_DEBOUNCE_THRESHOLD) {
                  // Still processing but no status -- keep showing last known or "Thinking..."
                  // Don't clear to null -- keep the indicator visible
                }
              }
            }

            // Mark activity if message exists in processing state
            if (target.status === 'processing') {
              lastActivityRef.current = Date.now();
            }

            // Stop polling when response is done (with content) OR task promoted (no content needed)
            const isDone = (target.status === 'done' && (target.content || target.type === 'task_promoted')) || target.type === 'confirmation';
            if (isDone) {
              clearInterval(poll);
              if (timeoutCheckRef.current) clearInterval(timeoutCheckRef.current);
              nullStatusCountRef.current = 0;
              setMessages(prev => prev.map(m =>
                m.id === tempAssistant
                  ? { ...m, id: target.id, content: target.content || '', status: target.status || 'done', type: target.type,
                      task_id: target.task_id, message_preview: target.message_preview, app_id: target.app_id,
                      confirmation_id: (target as any).confirmation_id, actions: (target as any).actions, buttons: (target as any).buttons,
                      expires_at: (target as any).expires_at, summary: (target as any).summary, labels: (target as any).labels,
                      ts: target.ts || m.ts }
                  : m
              ));
              setSending(false);
              setCurrentStatus(null);
              resetTurnActivity();
            }
          }
        } catch { /* ignore poll errors */ }
      }, 1500);

      // Inactivity-based timeout: check every 5s if backend went silent
      const startTime = Date.now();
      timeoutCheckRef.current = setInterval(() => {
        const now = Date.now();
        const silentMs = now - lastActivityRef.current;
        const totalMs = now - startTime;

        // Timeout if: 30s of silence OR 5min absolute max
        if (silentMs > INACTIVITY_TIMEOUT_MS || totalMs > MAX_POLL_TIMEOUT_MS) {
          clearInterval(poll);
          if (timeoutCheckRef.current) clearInterval(timeoutCheckRef.current);
          setSending(prev => {
            if (prev) {
              setMessages(msgs => msgs.map(m =>
                m.id === tempAssistant && m.status === 'processing'
                  ? { ...m, content: 'Response timeout. Please try again.', status: 'error' }
                  : m
              ));
              setCurrentStatus(null);
              resetTurnActivity();
              nullStatusCountRef.current = 0;
            }
            return false;
          });
        }
      }, 5000);

    } catch (e: unknown) {
      // Show the server's own message when it is meaningful (e.g. the
      // action-limit verdict); bare status codes fall back to the generic.
      const _m = e instanceof Error ? e.message : '';
      const friendly = _m && _m.length > 4 ? _m : 'Failed to send. Try again.';
      setMessages(prev => prev.map(m =>
        m.id === tempAssistant
          ? { ...m, content: friendly, status: 'error' }
          : m
      ));
      setSending(false);
      setCurrentStatus(null);
      resetTurnActivity();
      nullStatusCountRef.current = 0;
    }
  }, [sending, userEmail, userRole, displayName]); // eslint-disable-line react-hooks/exhaustive-deps

  // Advisory cancel: signals the gateway to stop the in-flight turn, then
  // mirrors the same terminal-state teardown the stream-done path uses.
  const handleStop = useCallback(async () => {
    if (!streamingMsgId) return;
    try { await fetch(`/api/assistant/messages/${streamingMsgId}/cancel`, { method: 'POST' }); }
    catch { /* advisory */ }
    setStreamingMsgId(null); setSending(false); setCurrentStatus(null); resetTurnActivity();
  }, [streamingMsgId]);

  // Expose sendRef for external injection (e.g. GmailClient)
  useEffect(() => {
    if (!sendRef) return;
    sendRef.current = (text: string) => {
      inputRef.current?.setValue(text);
      sendMessage(text);
    };
  }, [sendRef, sendMessage]);

  const renderMessages = () => {
    const elements: React.ReactNode[] = [];
    const visibleMessages = messages.filter(m => m.status !== 'processing' || m.content);

    for (let i = 0; i < visibleMessages.length; i++) {
      const msg = visibleMessages[i];
      const prev = i > 0 ? visibleMessages[i - 1] : null;

      if (msg.ts && (!prev || isDifferentDay(prev.ts, msg.ts, resolvedTz))) {
        elements.push(<DayDivider key={`day-${msg.id}`} date={msg.ts} timezone={resolvedTz} />);
      }

      const { position, showAvatar, showTimestamp } = getGroupPosition(visibleMessages, i);
      const isLast = i === visibleMessages.length - 1 && msg.role === 'assistant';

      elements.push(
        <ChatMessageComponent
          key={msg.id}
          message={msg}
          timezone={resolvedTz}
          userEmail={userEmail}
          groupPosition={position}
          showAvatar={showAvatar}
          showTimestamp={showTimestamp}
          assistantAvatar={effectiveAvatar}
          assistantName={effectiveName}
          isLast={isLast}
          onSuggestion={(t) => sendMessage(t)}
          autoPlay={msg.role === 'assistant' && String(msg.id) === justCompletedId}
        />
      );
    }

    return elements;
  };

  return (
    <div className="w-full h-full flex flex-col bg-app text-body" data-chat-ready={!loading && ready ? 'true' : 'false'}>
      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto p-2 sm:p-3 md:p-4 lg:p-6 space-y-3 chat-scroll"
        style={{ opacity: ready ? 1 : 0 }}
      >
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin w-6 h-6 border-2 border-gray-700 border-t-blue-500 rounded-full" />
          </div>
        ) : messages.length === 0 ? (
          <ChatWelcome name={effectiveName} avatar={effectiveAvatar} onSuggestion={(t) => sendMessage(t)} />
        ) : (
          <>
            {renderMessages()}
          </>
        )}

        <TypingIndicator
          assistantName={effectiveName}
          statusText={currentStatus}
          steps={stream.toolCalls}
          phase={stream.phase}
          progressText={stream.progressText}
          thinkingText={stream.thinkingText}
          visible={sending}
          avatarSrc={effectiveAvatar}
        />

        <div ref={bottomAnchorRef} />
        <ScrollAnchor scrollRef={scrollContainerRef} deps={[messages.length, sending]} />
      </div>

      <ChatInput
        ref={inputRef}
        onSend={sendMessage}
        sending={sending}
        onStop={handleStop}
        placeholder={`Message ${effectiveName}...`}
      />
    </div>
  );
}
