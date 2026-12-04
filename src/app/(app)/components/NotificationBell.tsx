'use client';
import Tooltip from '@/components/chat/Tooltip';
import { useState, useRef, useEffect, useCallback } from 'react';
import { useAnchoredPanel } from '@/lib/shell/use-anchored-panel';

// Structured facts a producer wants RENDERED rather than read as prose --
// today an automation run's spend. Optional everywhere: every legacy record
// arrives without it, so the row must look exactly as it does now when absent.
interface NotificationChip {
  label: string;
  kind: string;
  value?: number;
}

interface NotificationItem {
  user_id: string;
  message: string;
  channel: string;
  extension_id: string;
  timestamp: string;
  meta?: {
    chips?: NotificationChip[];
    status?: string;
    rule_id?: number;
  };
}

// Credits are what the user's balance is actually denominated in, so that
// chip gets the emphasis; the dollar figure behind it is the underlying cost,
// and the rest is context. Unknown kinds fall back to neutral rather than
// being dropped -- a new producer should degrade, not disappear.
const CHIP_STYLES: Record<string, string> = {
  credits: 'bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30',
  cost_usd: 'bg-card text-muted ring-1 ring-inset border-hair',
  tokens: 'bg-card text-subtle',
  calls: 'bg-card text-subtle',
  model: 'bg-card text-subtle',
  byollm: 'bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30',
};

interface Props {
  userId: string;
  /**
   * WHERE the bell is mounted, which decides which way the panel opens.
   *
   * 'top'  -- in the top bar. The panel hangs down and is right-aligned,
   *           because the bell sits near the right edge of the window.
   * 'rail' -- in the left sidebar. Anchoring right-0/top-full there would
   *           push a 320px panel off the left edge of the screen, so it opens
   *           sideways instead: out of the rail and aligned to its foot.
   *
   * This is a placement concern, not a styling preference: the same panel is
   * unreachable in one position and correct in the other.
   */
  placement?: 'top' | 'rail';
}

const POLL_MS = 30_000;

// Plain, elder-friendly relative time: "just now", "5 min ago", "2 h ago",
// "3 d ago", else an absolute date. Falls back to the raw string on parse error.
function relativeTime(iso: string): string {
  if (!iso) return '';
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return iso;
  const secs = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (secs < 60) return 'just now';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} d ago`;
  try {
    return new Date(then).toLocaleDateString();
  } catch {
    return iso;
  }
}

// Exact, timezone-correct (browser-local) date+time: "19 Jul 2026, 17:54".
// 2026-07-19: the exact moment matters ("дата и время, это очень
// важно!"), relative time alone is not enough.
function exactTime(iso: string): string {
  if (!iso) return '';
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return '';
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    }).format(new Date(then));
  } catch {
    return '';
  }
}

export default function NotificationBell({ userId, placement = 'top' }: Props) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/notifications', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setItems(Array.isArray(data?.items) ? data.items : []);
      setLoaded(true);
    } catch {
      // Network hiccup, keep the last known list, try again next poll.
    }
  }, []);

  // Poll on mount and every 30s.
  useEffect(() => {
    if (!userId) return;
    fetchNotifications();
    const id = setInterval(fetchNotifications, POLL_MS);
    return () => clearInterval(id);
  }, [userId, fetchNotifications]);

  // Close the dropdown on outside click or Escape, and refresh when opened.
  useEffect(() => {
    if (!open) return;
    if (userId) void fetchNotifications();

    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        btnRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, userId, fetchNotifications]);

  const markAllRead = useCallback(async () => {
    // Optimistic clear so the elder user sees instant feedback.
    setItems([]);
    try {
      await fetch('/api/notifications/seen', { method: 'POST' });
    } catch {
      // If the clear failed, the next poll restores the list.
    }
  }, []);

  /*
   * The panel's placement is COMPUTED, not declared in classes.
   *
   * `left-full bottom-0` (rail) aligned the card's foot with a bell sitting at
   * y=66, so a ~400px card put its head at y=-294: most of it above the top of
   * the screen, unreachable. `top-full right-0` (top bar) has the mirror bug on
   * a short window. No anchor class can be right at every size, because an
   * absolutely-positioned box inside a 40px button cannot know where the
   * screen edges are -- see use-anchored-panel.ts.
   *
   * From the rail the card unfolds sideways; from the top bar, downward. In
   * both cases the hook clamps it inside the viewport and caps its height to
   * the room actually available, so a long list scrolls rather than spills.
   */
  const panelStyle = useAnchoredPanel(open, btnRef, {
    /*
     * BESIDE THE RAIL, not glued to it and not adrift in the middle.
     *
     * Both previous attempts were wrong in opposite directions. Tethered to
     * the bell, the card sat flush against the left edge and read as an
     * unfinished menu. Centred, it read as a modal popup and lost its
     * connection to the shell that launched it.
     *
     * Docked with one equal margin from the rail's edge and its top is what
     * a desktop OS actually does: unmistakably launched from the dock, and
     * unmistakably its own surface.
     */
    side: placement === 'rail' ? 'inset' : 'bottom',
    width: 420,
    maxHeight: 520,
  });

  const count = items.length;

  return (
    <div className="relative" ref={ref}>
      {/* Our tooltip, not the browser's `title`. `title` is drawn by the
          browser: it ignores the design system, waits ~1s, and -- the reason
          it matters here -- is clamped to nothing, so a hint on a control near
          an edge is drawn partly outside the panel. Ours measures against the
          viewport and clamps. */}
      <Tooltip text="Notifications" className="block">
      <button
        ref={btnRef}
        onClick={() => setOpen(o => !o)}
        className={`relative flex items-center justify-center transition-all ${
          placement === 'rail'
            // Square to the rail: the same 40px bordered tile as every pinned
            // app above it, so the column reads as one stack instead of a
            // strip of apps with a foreign control wedged into it.
            ? `w-10 h-10 rounded-xl border ${
                open
                  ? 'bg-surface-2 border-primary text-body'
                  : 'bg-surface-1 border-hair text-subtle hover:border-primary hover:bg-surface-2 hover:text-body'
              }`
            : 'w-9 h-9 rounded-lg text-muted hover:text-body hover:bg-card'
        }`}
        aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <svg
          className={placement === 'rail' ? 'w-[22px] h-[22px]' : 'w-5 h-5'}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        {count > 0 && (
          <span
            className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-red-500 text-white text-[11px] font-bold leading-none ring-2 ring-[var(--imp-color-surface-0)]"
            aria-hidden="true"
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      </Tooltip>

      {open && (
        <>
          {/* NO SCRIM.
              A scrim says "the rest of the screen is suspended until you deal
              with this", which is true of a modal and false of a notification
              panel -- you glance at it and carry on working. It came in with
              the centred layout to stop the card floating loose; docked beside
              the rail it no longer floats, so the dimming is pure obstruction.
              Dismissal is unaffected: the outside-click and Escape handlers
              above already own that, and always did. */}
        <div
          /* No anchor classes and no w-80: position, width and max height all
             come from the hook, which measures against the real viewport.
             flex-col + a scrolling body is what turns "capped height" into
             "scrolls inside" rather than "clipped". */
          className="bg-panel border border-default rounded-xl shadow-2xl z-50 overflow-hidden flex flex-col"
          style={panelStyle}
          role="dialog"
          aria-label="Notifications"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-hair shrink-0">
            <span className="text-sm font-semibold text-body">Notifications</span>
            {count > 0 && (
              <button
                onClick={markAllRead}
                className="text-xs font-medium text-primary hover:opacity-80 transition-opacity"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
            {!loaded ? (
              <p className="px-4 py-6 text-sm text-subtle text-center">Loading…</p>
            ) : count === 0 ? (
              <p className="px-4 py-8 text-sm text-muted text-center">
                No new notifications
              </p>
            ) : (
              <ul>
                {items.map((n, i) => (
                  <li
                    key={`${n.timestamp}-${i}`}
                    className="flex gap-3 px-4 py-3 border-b border-hair last:border-b-0 hover:bg-card/60 transition-colors"
                  >
                    <span
                      className="mt-1.5 w-2.5 h-2.5 rounded-full bg-primary shrink-0"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-body leading-snug break-words">
                        {n.message}
                      </p>
                      {n.meta?.chips?.length ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {n.meta.chips.map((c, ci) => (
                            <span
                              key={`${c.kind}-${ci}`}
                              className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-none ${
                                CHIP_STYLES[c.kind] ?? 'bg-card text-subtle'
                              }`}
                            >
                              {c.label}
                            </span>
                          ))}
                        </div>
                      ) : null}
                      <p className="mt-1 text-xs text-subtle">
                        {exactTime(n.timestamp) ? `${exactTime(n.timestamp)} · ` : ''}
                        {relativeTime(n.timestamp)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        </>
      )}
    </div>
  );
}
