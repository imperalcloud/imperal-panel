'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useEvent } from '@/lib/use-events';

interface ConfirmationAction {
  function_name: string;
  action_type: 'destructive' | 'write';
  params: Record<string, any>;
  description?: string;
  /** Itemized human targets (the WHO), server-resolved titles/emails. */
  items?: string[];
  item_count?: number;
}

interface Props {
  confirmationId: string;
  appId: string;
  actions: ConfirmationAction[];
  expiresAt: string;
  message?: string;
  /** Backend-rendered, user-language framing + chrome labels (ICNLI, the
   *  Panel has no i18n; the backend owns all human-facing text). */
  summary?: string;
  labels?: Record<string, string>;
  /**
   * persisted confirmation status from chat history
   * (set by backend `mark_confirmation_resolved` activity → "done" |
   * "cancelled" | "expired" | "failed", default "pending"). On reload OR
   * after a live re-fetch this drives the card's initial / current
   * visual state instead of the previous hardcoded 'pending'. Without
   * this, terminal cards render as fresh active and the watchdog timer
   * fires "Action completed, but live update failed" 60s after Confirm.
   */
  initialStatus?: string;
  onEdit?: () => void;
}

type CardState = 'pending' | 'confirmed' | 'cancelled' | 'expired' | 'executing' | 'failed';

// Poll cadence for live-update fallback: every 2s while we're waiting on the
// backend re-execution to write the final response to Redis. 30 attempts = 60s
// total; past that we surface a watchdog message rather than spin forever.
const POLL_INTERVAL_MS = 2000;
const POLL_MAX_ATTEMPTS = 30;

function humanize(key: string): string {
  return key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' ');
}

function preview(val: any, max = 120): string {
  const s = typeof val === 'string' ? val : JSON.stringify(val);
  return s.length > max ? s.slice(0, max) + '...' : s;
}

const KNOWN_ACTIONS: Record<string, string> = {
  apply_bulk_order_status: 'Update order statuses',
  delete_notes: 'Delete selected notes',
  delete_note: 'Delete note',
  delete_article: 'Delete article',
  delete_project: 'Delete project',
  delete_task: 'Delete task',
  delete_tasks: 'Delete selected tasks',
  delete_proxmox_guest: 'Delete virtual machine',
  clone_proxmox_guest: 'Clone virtual machine',
  restart_service: 'Restart service',
  purge_app: 'Permanently purge application',
  buy_tokens: 'Purchase credits / tokens',
  cancel_subscription: 'Cancel subscription',
  apply_db_search_replace: 'Apply database search and replace',
  clear_debug_log: 'Clear debug log',
  flush_object_cache: 'Flush object cache',
};

function formatFn(name: string): string {
  // Strip extension namespace prefix if present (e.g. "wordpress-hub__" or "wordpress-hub:")
  const cleanName = name.replace(/^.*?(__|:)/, '').replace(/^fn_/, '');
  if (KNOWN_ACTIONS[cleanName]) {
    return KNOWN_ACTIONS[cleanName];
  }
  const readable = cleanName.replace(/_/g, ' ');
  return readable.charAt(0).toUpperCase() + readable.slice(1);
}

async function readErrorDetail(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.detail === 'string') return body.detail;
    if (typeof body?.error === 'string') return body.error;
  } catch {}
  return `Request failed (${res.status})`;
}

function mapPersistedStatus(s?: string | null): CardState {
  // Backend emits "pending" | "done" | "cancelled" | "expired" | "failed"
  // (see backend confirmation delivery handler).
  // Map to internal CardState; "done" → 'confirmed' since the panel UI
  // doesn't have a separate `done` state (terminal vs in-flight is
  // distinguished by the polling effect, not the label).
  if (s === 'done') return 'confirmed';
  if (s === 'cancelled') return 'cancelled';
  if (s === 'expired') return 'expired';
  if (s === 'failed') return 'failed';
  return 'pending';
}

export function ConfirmationCard({ confirmationId, appId, actions, expiresAt, message, summary, labels, initialStatus, onEdit }: Props) {
  // seed local state from persisted status. Terminal
  // statuses (done/cancelled/expired/failed) skip the polling watchdog
  // entirely, see the wasPendingRef guard in the polling useEffect.
  const [state, setState] = useState<CardState>(() => mapPersistedStatus(initialStatus));
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [watchdog, setWatchdog] = useState(false);

  // when ChatClient re-fetches /api/assistant/messages
  // (via SSE message_delivered or the polling CustomEvent below) the
  // message.status field updates from "pending" → "done"/etc. Sync the
  // card's local state to the fresh prop so the watchdog timer exits
  // and the buttons disappear.
  useEffect(() => {
    if (!initialStatus) return;
    const next = mapPersistedStatus(initialStatus);
    if (next !== 'pending') {
      setState(next);
    }
  }, [initialStatus]);

  // Local TTL expiry tracking. Backend writes TTL=300s on confirmation key
  // if user waits past that the Redis key is gone and POST would 404.
  useEffect(() => {
    // BUG-I fix (KB-7b, 2026-05-16): terminal-on-mount cards (confirmed /
    // cancelled / failed via initialStatus from chat history) must NOT be
    // overridden to 'expired' just because wall-clock crossed expiresAt.
    // seeded local state from message.status correctly, but this TTL
    // useEffect ran independently and clobbered the seed when scrolling
    // back to old confirmation cards. Guard via functional setState, only
    // promote pending → expired; leave any terminal state intact.
    setState((prev) => {
      if (prev !== 'pending') return prev;
      if (new Date(expiresAt).getTime() <= Date.now()) return 'expired';
      return prev;
    });
    const remaining = new Date(expiresAt).getTime() - Date.now();
    if (remaining <= 0) return;
    const timer = setTimeout(() => {
      setState((prev) => (prev === 'pending' ? 'expired' : prev));
    }, remaining);
    return () => clearTimeout(timer);
  }, [expiresAt]);

  // SSE-driven state transitions (independent of our own POST path, covers
  // the case where another tab / automation resolves the confirmation).
  useEvent('hub', useCallback((event: any) => {
    if (!event.id || event.id !== confirmationId) return;
    const action = event.action;
    if (action === 'confirmation.expired') setState('expired');
    else if (action === 'confirmation.cancelled') setState('cancelled');
    else if (action === 'confirmation.confirmed') setState('confirmed');
    // BUG-8 fix 2026-05-06: confirmation.failed = user accepted the action
    // BUT downstream tool errored (FK violation, external API fail, etc).
    // Render terminal red state immediately, no watchdog spinner.
    else if (action === 'confirmation.failed') setState('failed');
  }, [confirmationId]));

  // Live-update fallback, poll every 2s while the card is in a transient
  // "waiting for backend re-execution" state. When the backend delivery
  // activity overwrites the Redis message (type=confirmation → function_call),
  // ChatMessage's isConfirmation check will fail and this component unmounts
  // naturally, the interval is cleaned up by the effect's return.
  //
  // Why this exists: the prior 3-setTimeout pattern (3/6/10s) gave up after
  // 10s of waiting. If backend re-execution was slower (BYOLLM, multi-step
  // chain) OR the message_delivered SSE event was dropped, the card was
  // stuck in "Confirmed, executing..." forever and only a page reload
  // showed the real response.
  // track whether the card has been in pending state
  // during THIS mount. If the card was loaded already terminal (initialStatus
  // != "pending"), the polling watchdog must NOT fire, there is nothing
  // pending to wait for. Without this guard, terminal cards on reload would
  // poll for 60s and then show "Action completed, but live update failed".
  const wasPendingRef = useRef<boolean>(state === 'pending');
  useEffect(() => {
    if (state === 'pending') wasPendingRef.current = true;
  }, [state]);

  useEffect(() => {
    if (state !== 'confirmed' && state !== 'executing') return;  // 'failed' is also terminal, no polling
    if (!wasPendingRef.current) return;  // terminal-on-mount; no polling.
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      if (attempts > POLL_MAX_ATTEMPTS) {
        clearInterval(timer);
        setWatchdog(true);
        return;
      }
      window.dispatchEvent(new CustomEvent('imperal:confirmation-resolved'));
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [state]);

  async function handleConfirm() {
    if (state !== 'pending') return;
    setErrorMsg(null);
    setWatchdog(false);
    setLoading(true);
    setState('executing');
    try {
      const res = await fetch(`/api/confirmations/${confirmationId}/accept`, { method: 'POST' });
      if (!res.ok) {
        const detail = await readErrorDetail(res);
        if (res.status === 404 || /expired/i.test(detail)) {
          setState('expired');
          setErrorMsg(null);
        } else {
          setErrorMsg(detail);
          setState('pending');
        }
      } else {
        setState('confirmed');
        // Structured accept (2026-06-18): POST /accept (above) marks the
        // confirmation AND wakes the backend via a STRUCTURED confirmation_control
        // signal, server-side in the gateway. There is NO client-side synthetic
        // user message anymore, the user never sees a fabricated, hardcoded-
        // language "Подтверждаю." bubble (ICNLI: the backend owns all language).
        // The user can still type "yes"/"да" manually as a fallback.
        // Kick an immediate refetch so ChatClient picks up the delivered result
        // without waiting for the first poll tick.
        window.dispatchEvent(new CustomEvent('imperal:confirmation-resolved'));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error');
      setState('pending');
    }
    setLoading(false);
  }

  async function handleCancel() {
    if (state !== 'pending') return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/confirmations/${confirmationId}/cancel`, { method: 'POST' });
      if (res.ok) {
        setState('cancelled');
      } else {
        const detail = await readErrorDetail(res);
        if (res.status === 404 || /expired/i.test(detail)) {
          setState('expired');
        } else {
          setErrorMsg(detail);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error');
    }
    setLoading(false);
  }

  const disabled = state !== 'pending' || loading;
  const isDestructive = actions.some(a => a.action_type === 'destructive');

  // Localized chrome from the backend (ICNLI: Panel has no i18n; English
  // fallbacks keep the card safe if a label is missing).
  const L = labels || {};
  const stateConfig: Record<CardState, { text: string; color: string; border: string }> = {
    pending: { text: '', color: '', border: isDestructive ? 'border-red-500/40' : 'border-yellow-500/40' },
    confirmed: { text: L.confirmed || 'Confirmed, executing...', color: 'text-green-400', border: 'border-green-500/30' },
    cancelled: { text: L.cancelled || 'Cancelled', color: 'text-zinc-500', border: 'border-zinc-700/50' },
    expired: { text: L.expired || 'Expired', color: 'text-zinc-600', border: 'border-zinc-700/30' },
    executing: { text: L.executing || 'Executing...', color: 'text-blue-400', border: 'border-blue-500/30' },
    // BUG-8 fix 2026-05-06: distinct red error state when downstream tool
    // errored after acceptance. Pre-fix the backend hardcoded "done" status
    // regardless of execution outcome and Panel rendered green checkmark
    // on silent failures (FK violations, external API errors, etc.).
    failed: { text: L.failed || 'Action failed, see chat for details', color: 'text-red-400', border: 'border-red-500/40' },
  };

  const sc = stateConfig[state];
  const isDone = state !== 'pending' && state !== 'executing';  // 'failed' is terminal, included via != 'pending|executing'
  const showWatchdog = watchdog && (state === 'confirmed' || state === 'executing');

  return (
    <div className={`glass-panel animate-spring-pop rounded-xl border ${sc.border} ${isDone ? 'opacity-60' : ''} transition-all max-w-md shadow-2xl overflow-hidden`}>
      {/* Header: 2-Step Confirmation */}
      <div className={`px-3.5 py-2 flex items-center gap-2 border-b border-zinc-800/50 ${
        isDestructive ? 'bg-red-950/30' : 'bg-yellow-950/20'
      } rounded-t-xl`}>
        <span className={`text-xs font-semibold ${isDestructive ? 'text-red-400' : 'text-yellow-400'}`}>
          {L.title || '2-Step Confirmation'}
        </span>
        {actions.length > 0 && (
          <span className={`text-[9px] px-1.5 py-0.5 rounded ${
            isDestructive ? 'bg-red-500/20 text-red-400' : 'bg-yellow-500/15 text-yellow-400'
          }`}>
            {L.badge || (isDestructive ? 'destructive' : 'write')}
          </span>
        )}
      </div>

      {/* What is being confirmed */}
      <div className="px-3.5 py-2.5 space-y-2">
        {(summary || message) && (
          <div className="text-xs text-zinc-300 leading-relaxed">{summary || message}</div>
        )}

        {/* Action details */}
        {actions.length > 0 && (
          <div className={`space-y-1.5 ${(summary || message) ? 'pt-1.5 border-t border-zinc-800/50' : ''}`}>
            {actions.map((action, i) => (
              <div key={i}>
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-[11px] font-mono text-zinc-400">
                    {formatFn(action.function_name)}
                  </span>
                </div>
                {/* The WHO: prefer server-resolved human items (titles/emails);
                    fall back to raw params when items are absent. */}
                {(action.items && action.items.length > 0) ? (
                  <div className="space-y-0.5 ml-0.5">
                    {action.items.map((it, j) => (
                      <div key={j} className="text-[11px] text-zinc-400 truncate">
                        {preview(it, 80)}
                      </div>
                    ))}
                  </div>
                ) : (Object.keys(action.params || {}).length > 0 && (
                  <div className="space-y-0.5 ml-0.5">
                    {Object.entries(action.params).map(([key, val]) => (
                      <div key={key} className="text-[11px] text-zinc-500 truncate">
                        <span className="text-zinc-600">{humanize(key)}:</span>{' '}
                        {preview(val, 80)}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Error banner (POST failure that didn't advance state to expired) */}
      {errorMsg && state === 'pending' && (
        <div className="px-3.5 py-2 text-xs text-red-400 border-t border-red-900/40 bg-red-950/20">
          {errorMsg}
        </div>
      )}

      {/* Status or buttons */}
      {state !== 'pending' ? (
        <div className={`px-3.5 py-2 text-xs ${sc.color} border-t border-zinc-800/50`}>
          {sc.text}
          {showWatchdog && (
            <div className="mt-1.5 text-[11px] text-amber-400/80">
              Action completed, but live update failed. Reload the chat to see the result.
            </div>
          )}
        </div>
      ) : (
        <div className="px-3.5 py-2 flex items-center gap-2 border-t border-zinc-800/50">
          <button
            onClick={handleConfirm}
            disabled={disabled}
            className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors ${
              isDestructive
                ? 'bg-red-600 hover:bg-red-500 text-white'
                : 'bg-green-600 hover:bg-green-500 text-white'
            } disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            {loading ? (L.executing || 'Executing...') : (L.confirm || (isDestructive ? 'Delete' : 'Confirm'))}
          </button>
          <button
            onClick={handleCancel}
            disabled={disabled}
            className="px-3 py-1 text-xs font-medium rounded-lg bg-zinc-700 hover:bg-zinc-600 text-zinc-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {L.cancel || 'Cancel'}
          </button>
        </div>
      )}
    </div>
  );
}
