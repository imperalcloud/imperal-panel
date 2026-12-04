'use client';

import { useEffect, useRef, useState } from 'react';
import type { Conversation } from './types';

interface Props {
  conversations: Conversation[];
  activeId: string | null;
  activeTerminalId?: string | null;
  selectedId: string | null;
  loading: boolean;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => Promise<unknown> | unknown;
  onPin: (id: string, pinned: boolean) => Promise<unknown> | unknown;
  onDelete: (c: Conversation) => void;
}

function formatDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';

  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  const isYesterday =
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString() ===
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).toDateString();

  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });

  if (isToday) {
    return `Today, ${timeStr}`;
  }
  if (isYesterday) {
    return `Yesterday, ${timeStr}`;
  }

  const isCurrentYear = d.getFullYear() === now.getFullYear();
  const dateStr = d.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(isCurrentYear ? {} : { year: 'numeric' }),
  });

  return `${dateStr}, ${timeStr}`;
}

function SurfaceBadge({ surface }: { surface?: string }) {
  if (!surface) return null;
  const s = surface.toLowerCase();
  if (s.includes('terminal')) {
    return (
      <span
        title="Session created in Terminal (Webbee Code)"
        className="inline-flex items-center gap-1 rounded border border-hair bg-raised px-1.5 py-0.5 text-[9px] font-medium text-body"
      >
        <span className="font-mono text-[8px] text-muted">&gt;_</span>
        Terminal
      </span>
    );
  }
  if (s.includes('tg') || s.includes('telegram')) {
    return (
      <span
        title="Session created via Telegram"
        className="inline-flex items-center gap-1 rounded border border-info bg-panel px-1.5 py-0.5 text-[9px] font-medium text-info"
      >
        <span aria-hidden="true">✈</span>
        Telegram
      </span>
    );
  }
  return (
    <span
      title="Session created in Web Panel"
      className="inline-flex items-center gap-1 rounded border border-primary bg-panel px-1.5 py-0.5 text-[9px] font-medium text-primary"
    >
      <span aria-hidden="true">🌐</span>
      Panel
    </span>
  );
}

export default function ThreadList({
  conversations,
  activeId,
  activeTerminalId,
  selectedId,
  loading,
  onSelect,
  onNew,
  onRename,
  onPin,
  onDelete,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId) inputRef.current?.focus();
  }, [editingId]);

  const beginEdit = (c: Conversation) => {
    setEditingId(c.id);
    setDraft(c.title || '');
  };

  const commit = async () => {
    const id = editingId;
    if (!id) return;
    const next = draft.trim();
    setEditingId(null);
    if (next) await onRename(id, next);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between px-3 py-2 shrink-0 border-b border-hair">
        <span className="text-[11px] uppercase tracking-wide text-muted font-medium">
          Threads
        </span>
        <button
          type="button"
          onClick={onNew}
          title="Start a new conversation"
          className="flex min-h-9 sm:min-h-0 items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-on-primary transition-colors hover:bg-primary-hover"
        >
          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          New
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-2 py-2">
        {loading && conversations.length === 0 && (
          <div className="px-2 py-6 text-center text-xs text-subtle">Loading…</div>
        )}

        {!loading && conversations.length === 0 && (
          <div className="px-3 py-8 text-center">
            <p className="text-xs text-muted">No conversations yet.</p>
            <p className="mt-1 text-[11px] text-subtle">
              Everything you say to Webbee lands here.
            </p>
          </div>
        )}

        {conversations.map((c) => {
          const isSelected = c.id === selectedId;
          const isLiveHub = c.id === activeId;
          const isLiveTerminal = Boolean(activeTerminalId && c.id === activeTerminalId);
          const dateLabel = formatDate(c.updated_at || c.created_at);

          return (
            <div
              key={c.id}
              onClick={() => editingId !== c.id && onSelect(c.id)}
              className={`group mb-1.5 cursor-pointer rounded-lg border px-2.5 py-2 transition-colors ${
                isSelected
                  ? 'border-default bg-raised text-body'
                  : 'border-transparent text-muted hover:bg-raised/60 hover:text-body'
              }`}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  {editingId === c.id ? (
                    <input
                      ref={inputRef}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={() => void commit()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void commit();
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="w-full rounded border border-primary bg-panel px-1.5 py-0.5 text-xs text-body outline-none"
                    />
                  ) : (
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {c.pinned && (
                          <svg className="h-3 w-3 shrink-0 text-warning" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M16 3v2l-1 1v4l3 3v2h-5v6l-1 1-1-1v-6H6v-2l3-3V6L8 5V3h8z" />
                          </svg>
                        )}
                        <span className={`truncate text-xs font-semibold ${isSelected ? 'text-body' : 'text-muted'}`}>
                          {c.title || 'Untitled'}
                        </span>
                        {isLiveHub && (
                          <span
                            title="Active conversation in Live Hub Chat across all surfaces"
                            className="shrink-0 rounded border border-success bg-panel px-1 py-px text-[9px] font-semibold text-success"
                          >
                            Live Hub
                          </span>
                        )}
                        {isLiveTerminal && (
                          <span
                            title="Active coding session in the terminal"
                            className="shrink-0 rounded border border-warning bg-panel px-1 py-px text-[9px] font-semibold text-warning"
                          >
                            Live Terminal
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {c.last_message_preview && editingId !== c.id && (
                    <p className={`mt-0.5 truncate text-[11px] ${isSelected ? 'text-muted' : 'text-subtle'}`}>
                      {c.last_message_preview}
                    </p>
                  )}

                  <div className={`mt-1.5 flex items-center justify-between gap-1 text-[10px] flex-wrap ${isSelected ? 'text-muted' : 'text-subtle'}`}>
                    <div className="flex items-center gap-1.5">
                      <SurfaceBadge surface={c.primary_surface} />
                      <span>
                        {c.message_count} {c.message_count === 1 ? 'msg' : 'msgs'}
                      </span>
                    </div>

                    {dateLabel && (
                      <span
                        title={new Date(c.updated_at || c.created_at || '').toLocaleString()}
                        className={`inline-flex items-center gap-1 text-[10px] font-medium tabular-nums ${isSelected ? 'text-muted' : 'text-subtle'}`}
                      >
                        <svg className="h-2.5 w-2.5 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        {dateLabel}
                      </span>
                    )}
                  </div>
                </div>

                {editingId !== c.id && (
                  <div className="flex shrink-0 items-center gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                    <button
                      type="button"
                      title={c.pinned ? 'Unpin' : 'Pin to top'}
                      onClick={(e) => { e.stopPropagation(); void onPin(c.id, !c.pinned); }}
                      className="rounded p-1 text-subtle hover:bg-raised hover:text-warning transition-colors"
                    >
                      <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M16 3v2l-1 1v4l3 3v2h-5v6l-1 1-1-1v-6H6v-2l3-3V6L8 5V3h8z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      title="Rename"
                      onClick={(e) => { e.stopPropagation(); beginEdit(c); }}
                      className="rounded p-1 text-subtle hover:bg-raised hover:text-body transition-colors"
                    >
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round"
                              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      title="Delete"
                      onClick={(e) => { e.stopPropagation(); onDelete(c); }}
                      className="rounded p-1 text-subtle hover:bg-raised hover:text-danger transition-colors"
                    >
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round"
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
