'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Conversation, ThreadMessage } from './types';
import MarkdownMessage from '@/components/ui/MarkdownMessage';
import EmptyState from '@/components/ui/EmptyState';

// Reading pane for one thread from Tenant Vault storage.
// Supports infinite scroll upwards with backwards pagination (before_seq),
// surface badges per message, and an explicit "Make active in Hub" action.

interface Props {
  conversation: Conversation | null;
  messages: ThreadMessage[];
  loading: boolean;
  loadingOlder?: boolean;
  hasMore?: boolean;
  onLoadOlder?: () => void;
  error: string;
  isActive: boolean;
  isLiveTerminal?: boolean;
  onActivate: (id: string) => Promise<unknown> | unknown;
  onSteerTerminal?: (id: string, text: string) => Promise<unknown> | unknown;
  onOpenLiveChat?: () => void;
  onBack: () => void;
}

function stamp(ts?: string): string {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString([], {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function MessageSurfaceBadge({ surface, isUser }: { surface?: string; isUser: boolean }) {
  if (!surface) return null;
  const s = surface.toLowerCase();
  if (s.includes('terminal')) {
    return (
      <span
        title="Sent from Terminal (Webbee Code)"
        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-medium ${
          isUser
            ? 'border-hair bg-panel text-body'
            : 'border-hair bg-raised text-body'
        }`}
      >
        <span className="font-mono text-[8px] text-muted">&gt;_</span>
        Terminal
      </span>
    );
  }
  if (s.includes('tg') || s.includes('telegram')) {
    return (
      <span
        title="Sent via Telegram"
        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-medium ${
          isUser
            ? 'border-hair bg-panel text-info'
            : 'border-info bg-panel text-info'
        }`}
      >
        <span aria-hidden="true">✈</span>
        Telegram
      </span>
    );
  }
  return (
    <span
      title="Sent from Web Panel"
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-medium ${
        isUser
          ? 'border-hair bg-panel text-success'
          : 'border-success bg-panel text-success'
      }`}
    >
      <span aria-hidden="true">💬</span>
      Panel
    </span>
  );
}

export default function MessageView({
  conversation,
  messages,
  loading,
  loadingOlder = false,
  hasMore = false,
  onLoadOlder,
  error,
  isActive,
  isLiveTerminal = false,
  onActivate,
  onSteerTerminal,
  onOpenLiveChat,
  onBack,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const prevScrollHeightRef = useRef<number>(0);
  const [activating, setActivating] = useState(false);
  const [steerText, setSteerText] = useState('');
  const [sendingSteer, setSendingSteer] = useState(false);
  const [steerNotice, setSteerNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && messages.length && !loadingOlder) {
      endRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [loading, conversation?.id]);

  useLayoutEffect(() => {
    if (containerRef.current && prevScrollHeightRef.current > 0) {
      const diff = containerRef.current.scrollHeight - prevScrollHeightRef.current;
      if (diff > 0) {
        containerRef.current.scrollTop += diff;
      }
      prevScrollHeightRef.current = 0;
    }
  }, [messages.length]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    if (target.scrollTop < 60 && hasMore && !loading && !loadingOlder && onLoadOlder) {
      prevScrollHeightRef.current = target.scrollHeight;
      onLoadOlder();
    }
  };

  const handleActivate = async () => {
    if (!conversation?.id || activating) return;
    setActivating(true);
    try {
      await onActivate(conversation.id);
    } finally {
      setActivating(false);
    }
  };

  const handleSendSteer = async () => {
    const text = steerText.trim();
    if (!conversation?.id || !text || sendingSteer || !onSteerTerminal) return;
    setSendingSteer(true);
    setSteerNotice(null);
    try {
      const ok = await onSteerTerminal(conversation.id, text);
      if (ok) {
        setSteerText('');
        setSteerNotice('Instruction injected into live terminal session');
        setTimeout(() => setSteerNotice(null), 4000);
      } else {
        setSteerNotice('Failed to steer session (session may be inactive)');
      }
    } catch {
      setSteerNotice('Error sending instruction');
    } finally {
      setSendingSteer(false);
    }
  };

  if (!conversation) {
    return (
      <div className="flex h-full items-center justify-center">
        <EmptyState
          title="Pick a conversation to read it"
          description="Everything you and Webbee have discussed lives here, preserved across the panel, Telegram and the coding terminal."
        />
      </div>
    );
  }

  const isTerminalThread = conversation.kind === 'terminal';

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-card">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-3 border-b border-hair bg-panel px-4 py-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            title="Back to threads"
            aria-label="Back to threads"
            className="-ml-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-body sm:hidden"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-body">
                {conversation.title || 'Untitled conversation'}
              </h2>
              {conversation.primary_surface && (
                <MessageSurfaceBadge surface={conversation.primary_surface} isUser={false} />
              )}
              {isLiveTerminal ? (
                <span className="shrink-0 rounded border border-info bg-panel px-1.5 py-0.5 text-[9px] font-semibold text-info">
                  Live Terminal
                </span>
              ) : isActive ? (
                <span className="shrink-0 rounded border border-success bg-panel px-1.5 py-0.5 text-[9px] font-semibold text-success">
                  Live Panel
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-[11px] text-muted truncate">
              {conversation.message_count} {conversation.message_count === 1 ? 'message' : 'messages'}
              {conversation.updated_at ? ` · Updated ${stamp(conversation.updated_at)}` : ''}
              {isLiveTerminal
                ? ' · Active Terminal Session'
                : isActive
                ? ' · Active in Hub'
                : ' · Vault archive preview'}
            </p>
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2 shrink-0">
          {isActive ? (
            onOpenLiveChat && (
              <button
                type="button"
                onClick={onOpenLiveChat}
                className="inline-flex min-h-9 sm:min-h-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-on-primary transition-colors hover:bg-primary-hover"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.86 9.86 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                Open Live Chat
              </button>
            )
          ) : !isTerminalThread && (
            <button
              type="button"
              onClick={handleActivate}
              disabled={activating}
              title="Make this conversation the active live thread across all devices"
              className="inline-flex min-h-9 sm:min-h-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-50"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
              {activating ? 'Switching…' : 'Make active in Hub'}
            </button>
          )}
        </div>
      </div>

      {/* Message Stream */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4"
      >
        {hasMore && (
          <div className="py-2 text-center">
            {loadingOlder ? (
              <span className="text-xs text-subtle">Loading older messages…</span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (containerRef.current) prevScrollHeightRef.current = containerRef.current.scrollHeight;
                  onLoadOlder?.();
                }}
                className="rounded-md border border-hair bg-panel px-3 py-1 text-xs font-medium text-muted hover:bg-raised hover:text-body transition-colors"
              >
                ↑ Load older history
              </button>
            )}
          </div>
        )}

        {loading && messages.length === 0 && (
          <div className="space-y-3 py-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className={`flex ${i % 2 ? 'justify-end' : 'justify-start'}`}>
                <div className="h-12 w-2/3 animate-pulse rounded-2xl bg-raised" />
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="rounded-lg border border-danger bg-panel px-3 py-2 text-xs text-danger">
            {error}
          </div>
        )}

        {!loading && !error && messages.length === 0 && (
          <p className="py-12 text-center text-xs text-muted">
            This conversation is empty.
          </p>
        )}

        {messages.map((m, i) => {
          const mine = m.role === 'user';
          return (
            <div key={m.id || m.seq || i} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                  mine
                    ? 'rounded-br-md bg-primary text-on-primary'
                    : 'rounded-bl-md border border-hair bg-panel text-body'
                }`}
              >
                {mine ? (
                  <div className="whitespace-pre-wrap break-words">{m.content}</div>
                ) : (
                  <div className="imp-markdown prose max-w-none prose-p:leading-relaxed prose-pre:my-1 prose-code:text-xs">
                    <MarkdownMessage content={m.content} />
                  </div>
                )}
                <div
                  className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
                    mine ? 'text-on-primary opacity-80' : 'text-muted'
                  }`}
                >
                  <MessageSurfaceBadge surface={m.surface} isUser={mine} />
                  {m.ts && <span>{stamp(m.ts)}</span>}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Terminal Session Steer Bar */}
      {isLiveTerminal && isTerminalThread && onSteerTerminal && (
        <div className="border-t border-hair bg-panel p-3 shrink-0">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="h-2 w-2 rounded-full bg-info animate-pulse" />
            <span className="text-[11px] font-medium text-info">
              Live Terminal Coding Session Active
            </span>
            {steerNotice && (
              <span className="text-[11px] text-muted ml-auto">
                {steerNotice}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={steerText}
              onChange={(e) => setSteerText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendSteer();
                }
              }}
              placeholder="Inject instruction into active terminal session (Esc/prompt)..."
              disabled={sendingSteer}
              className="flex-1 rounded-lg border border-default bg-card px-3 py-1.5 text-xs text-body placeholder:text-subtle focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void handleSendSteer()}
              disabled={sendingSteer || !steerText.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-on-primary transition-colors hover:bg-primary-hover disabled:opacity-50"
            >
              {sendingSteer ? 'Sending…' : 'Send'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
