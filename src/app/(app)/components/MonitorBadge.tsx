'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useEvent, useSSEStatus } from '@/lib/use-events';
import { useSession } from '@/lib/use-session';
import { useTurnActivity } from '@/lib/turn-activity';
import Tooltip from '@/components/chat/Tooltip';

interface Props {
  onClick: () => void;
}

/**
 * Tray spinner driven entirely by SSE events, no API polling for count.
 *
 * Event-driven architecture (2026-05-16, per user feedback):
 *   - Listen to `task` scope SSE events: promoted / progress add task to set,
 *     completed / failed / cancelled / timeout / expired remove from set.
 *   - Spinner visibility = set.size > 0 (state-driven, no race with API).
 *   - SSE connection health: on `disconnected` longer than KEEPALIVE_GRACE_MS,
 *     clear the set (treat as stale state; user reload re-syncs via initial fetch).
 *   - On `connected` (initial or reconnect): single sync fetch /api/tasks/active
 *     to recover any tasks that started while we were disconnected.
 *
 * Why this matters: chain steps complete in 1-7s, faster than 30s polling
 * could ever surface. The legacy `useEvent → setInterval(syncCount, 30000)`
 * loop never showed the spinner because API fetch raced with backend SREM
 * on complete_task. Event-driven flow is the correct architecture.
 *
 * Phase A update (2026-06-08): busy also reflects the foreground chat turn
 * via the turn-activity store, so the spinner is guaranteed during any active
 * chat send, not just promoted background tasks.
 */

const KEEPALIVE_GRACE_MS = 10000;

export default function MonitorBadge({ onClick }: Props) {
  const session = useSession();
  const currentUserId = session?.imperal_id || session?.user_id || '';

  const [activeTasks, setActiveTasks] = useState<Set<string>>(() => new Set());
  const sseStatus = useSSEStatus();
  const disconnectClearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turn = useTurnActivity();

  const bgCount = activeTasks.size;
  // Tray task spinner represents ONLY actual running background tasks.
  // Foreground chat turns have their own dedicated indicator inside chat,
  // avoiding false alarm task activity in the system tray.
  const busy = bgCount > 0;

  const syncFromApi = useCallback(async () => {
    try {
      const res = await fetch('/api/tasks/active');
      if (res.ok) {
        const tasks = await res.json();
        if (Array.isArray(tasks)) {
          const liveIds = new Set<string>();
          for (const t of tasks) {
            if (t.status === 'running' || t.status === 'promoted') {
              if (t.task_id) liveIds.add(String(t.task_id));
            }
          }
          setActiveTasks(liveIds);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    syncFromApi();
  }, [syncFromApi]);

  useEffect(() => {
    if (sseStatus === 'connected') {
      if (disconnectClearTimer.current) {
        clearTimeout(disconnectClearTimer.current);
        disconnectClearTimer.current = null;
      }
      syncFromApi();
    } else if (sseStatus === 'disconnected' || sseStatus === 'reconnecting') {
      if (!disconnectClearTimer.current) {
        disconnectClearTimer.current = setTimeout(() => {
          setActiveTasks(new Set());
          disconnectClearTimer.current = null;
        }, KEEPALIVE_GRACE_MS);
      }
    }
    return () => {
      if (disconnectClearTimer.current) {
        clearTimeout(disconnectClearTimer.current);
        disconnectClearTimer.current = null;
      }
    };
  }, [sseStatus, syncFromApi]);

  useEvent('task', useCallback((event) => {
    const eventUserId = (event.data as any)?.user_id;
    if (currentUserId && eventUserId && eventUserId !== currentUserId) return;
    const taskId = String(event.id || (event.data as any)?.task_id || '');
    if (!taskId) return;

    const action = String(event.action || '').toLowerCase();
    if (action === 'promoted' || action === 'created' || action === 'progress') {
      setActiveTasks(prev => {
        if (prev.has(taskId)) return prev;
        const next = new Set(prev);
        next.add(taskId);
        return next;
      });
    } else if (
      action === 'completed' || action === 'failed' ||
      action === 'cancelled' || action === 'timeout' ||
      action === 'expired'
    ) {
      setActiveTasks(prev => {
        if (!prev.has(taskId)) return prev;
        const next = new Set(prev);
        next.delete(taskId);
        return next;
      });
    }
  }, [currentUserId]));

  return (
    <Tooltip text={busy ? (bgCount > 0 ? `${bgCount} background task${bgCount !== 1 ? 's' : ''} running` : 'Webbee is working…') : 'Task Manager, view and manage background tasks'} side="bottom">
      <button
        onClick={onClick}
        className="w-6 h-6 flex items-center justify-center rounded-md hover:bg-zinc-700/50 transition-colors"
      >
        {busy ? (
          <span className="flex items-center gap-0.5 text-xs text-zinc-400">
            <svg className="w-3 h-3 text-blue-400 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            {bgCount > 0 && <span className="tabular-nums">{bgCount}</span>}
          </span>
        ) : (
          <svg className="w-3.5 h-3.5 text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <rect x="14" y="14" width="7" height="7" rx="1" />
          </svg>
        )}
      </button>
    </Tooltip>
  );
}
