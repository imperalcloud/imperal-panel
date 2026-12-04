'use client';

import { useCallback, useState } from 'react';
import { useConversations, useThreadMessages } from './use-conversations';
import ThreadList from './ThreadList';
import MessageView from './MessageView';
import DeleteDialog from './DeleteDialog';
import PageChatMount from '@/components/chat/PageChatMount';
import type { Conversation } from './types';

// The Conversations Room: every conversation across all surfaces in one place.
//
// Composition matches Ops and Agents: shared header with Refresh, two panes on
// tablet/desktop, one pane at a time on a phone with a single back bar.

export default function ConversationsRoom() {
  const room = useConversations();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'preview' | 'live'>('preview');
  const [pendingDelete, setPendingDelete] = useState<Conversation | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');

  const threadView = useThreadMessages(selectedId);
  const selectedConv = room.conversations.find((c) => c.id === selectedId) || null;
  const isLiveSelected = Boolean(selectedId && selectedId === room.activeId);

  const handleSelect = useCallback((id: string) => {
    setSelectedId(id);
    setViewMode('preview');
    setMobileView('detail');
  }, []);

  const handleNew = useCallback(async () => {
    const newId = await room.startNew();
    if (newId) {
      setSelectedId(newId);
      setViewMode('live');
      setMobileView('detail');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('imperal:chat-reload'));
      }
    }
  }, [room]);

  const handleActivate = useCallback(
    async (id: string) => {
      await room.activate(id);
      setSelectedId(id);
      setViewMode('live');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('imperal:chat-reload'));
      }
    },
    [room],
  );

  const handleOpenLiveChat = useCallback(() => {
    setViewMode('live');
  }, []);

  const handleDelete = useCallback(
    async (id: string) => {
      await room.remove(id);
      if (selectedId === id) {
        setSelectedId(null);
        setViewMode('preview');
        setMobileView('list');
      }
      if (id === room.activeId) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('imperal:chat-reload'));
        }
      }
    },
    [room, selectedId],
  );

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 px-1 shrink-0">
        <h1 className="text-lg font-semibold text-body">Conversations</h1>
        <p className="hidden text-xs text-subtle sm:block">
          Threads across panel, terminal and Telegram
        </p>
        <div className="ml-auto flex items-center gap-2">
          {room.activeId ? (
            <button
              type="button"
              onClick={() => {
                setSelectedId(room.activeId);
                setViewMode('live');
                setMobileView('detail');
              }}
              className="inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 rounded-lg border border-hair bg-card px-2.5 py-1 text-[11px] font-medium text-body transition-colors hover:bg-raised"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-success animate-pulse" />
              <span>Active Hub</span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => void room.refresh()}
            className="min-h-11 sm:min-h-0 rounded px-2 py-1 text-[11px] text-muted transition-colors hover:bg-raised hover:text-body"
          >
            Refresh
          </button>
        </div>
      </header>

      {room.error ? (
        <p className="mb-2 rounded border border-danger bg-card px-3 py-2 text-xs text-danger shrink-0">
          {room.error}
        </p>
      ) : null}

      <div className="flex min-h-0 flex-1 gap-4 overflow-hidden">
        <aside
          className={`min-h-0 w-full shrink-0 flex-col overflow-hidden rounded-lg border border-hair bg-card sm:flex sm:w-80 ${
            mobileView === 'detail' ? 'hidden' : 'flex'
          }`}
        >
          <ThreadList
            conversations={room.conversations}
            activeId={room.activeId}
            activeTerminalId={room.activeTerminalId}
            selectedId={selectedId}
            loading={room.loading}
            onSelect={handleSelect}
            onNew={handleNew}
            onRename={room.rename}
            onPin={room.setPinned}
            onDelete={setPendingDelete}
          />
        </aside>

        <main
          className={`min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-hair bg-card sm:flex ${
            mobileView === 'list' ? 'hidden' : 'flex'
          }`}
        >
          <div className="flex-1 min-h-0 min-w-0 overflow-hidden">
            {viewMode === 'live' ? (
              <div className="flex h-full flex-col">
                <div className="flex items-center justify-between gap-2 border-b border-hair bg-panel px-4 py-2.5 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileView('list')}
                      title="Back to threads"
                      className="-ml-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-body sm:hidden"
                      aria-label="Back to threads"
                    >
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                      </svg>
                    </button>
                    <span className="h-2 w-2 shrink-0 rounded-full bg-success" />
                    <span className="truncate text-xs font-medium text-body">Live Active Hub Chat</span>
                  </div>
                  {selectedId ? (
                    <button
                      type="button"
                      onClick={() => setViewMode('preview')}
                      className="shrink-0 rounded px-2 py-1 text-xs text-muted transition-colors hover:bg-raised hover:text-body"
                    >
                      View Vault Log
                    </button>
                  ) : null}
                </div>
                <div className="flex-1 min-h-0 min-w-0 overflow-hidden">
                  <PageChatMount className="h-full w-full" />
                </div>
              </div>
            ) : (
              <MessageView
                conversation={selectedConv}
                messages={threadView.messages}
                loading={threadView.loading}
                loadingOlder={threadView.loadingOlder}
                hasMore={threadView.hasMore}
                onLoadOlder={threadView.loadOlder}
                error={threadView.error}
                isActive={isLiveSelected}
                isLiveTerminal={Boolean(room.activeTerminalId && selectedId === room.activeTerminalId)}
                onActivate={handleActivate}
                onSteerTerminal={room.steerTerminal}
                onOpenLiveChat={handleOpenLiveChat}
                onBack={() => setMobileView('list')}
              />
            )}
          </div>
        </main>
      </div>

      <DeleteDialog
        target={pendingDelete}
        onCancel={() => setPendingDelete(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
