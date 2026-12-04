'use client';

/**
 * Toast — a transient notification that floats over the panel and fades away.
 *
 * WHY THIS FILE EXISTS (bug sweep #19, 2026-08-15):
 * Extensions had no declarative way to say "that worked" / "that failed"
 * without permanently occupying panel space with a ui.Alert banner. The SDK
 * now has `ui.Toast`; this is the half that renders it.
 *
 * WHY IT DOES NOT USE ui-kit's OWN ToastProvider/useToast:
 * Two hard facts about the vendored @imperal/ui-kit 0.2.0 build:
 *
 *   1. `useToast()` THROWS when there is no ToastProvider above it
 *      ("useToast must be used inside ToastProvider"), and
 *      DeclarativeRenderer wraps the tree in ImperalUIProvider ONLY — there is
 *      no ToastProvider anywhere in the declarative path. A component that
 *      called the hook would take down the whole extension panel on the very
 *      first toast.
 *   2. its toast markup is styled with `toast-info` / `toast-success` / ...
 *      classes that do not exist in @imperal/design-tokens at all, so even
 *      with a provider the tones would render unstyled.
 *
 * So this component is self-contained: it renders its own fixed-position
 * notification and uses the SAME palette ui-kit's own DAlert uses
 * (bg-primary/success/danger, plus the semantic bg-warning token), verified to
 * exist in the token CSS. It stays visually consistent with ui.Alert, which is
 * the intent — same vocabulary, same colours, different lifetime.
 *
 * Vocabulary is deliberately ui.Alert's: info | success | warn | error. The
 * SDK normalises the usual aliases ("warning" -> warn, "danger" -> error), so
 * an author never has to remember two spellings.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useImperalUI, type UIAction, type UINode } from '@imperal/ui-kit';

/** Same ramp DAlert uses — verified present in @imperal/design-tokens. */
const TONES = {
  info: {
    box: 'bg-primary/10 border-primary/20 text-primary',
    icon: 'text-primary',
    Icon: Info,
  },
  success: {
    box: 'bg-success/10 border-success/20 text-success',
    icon: 'text-success',
    Icon: CheckCircle2,
  },
  warn: {
    // Semantic token, not the raw yellow-500 ui-kit's own DAlert still uses:
    // --imp-color-warning exists in @imperal/design-tokens and the panel's
    // design-system lint rule requires it over palette literals.
    box: 'bg-warning/10 border-warning/20 text-warning',
    icon: 'text-warning',
    Icon: AlertTriangle,
  },
  error: {
    box: 'bg-danger/10 border-danger/20 text-danger',
    icon: 'text-danger',
    Icon: XCircle,
  },
} as const;

type Tone = keyof typeof TONES;

/** Aliases accepted defensively: the SDK normalises, but a hand-built node may not. */
const TONE_ALIASES: Record<string, Tone> = {
  warning: 'warn',
  danger: 'error',
  err: 'error',
  ok: 'success',
};

function resolveTone(raw: unknown): Tone {
  if (typeof raw !== 'string') return 'info';
  const key = raw.trim().toLowerCase();
  if (key in TONES) return key as Tone;
  return TONE_ALIASES[key] ?? 'info';
}

const DEFAULT_DURATION = 5000;

type Props = { node: UINode; onAction?: (action: UIAction) => void | Promise<void> };

export default function DToast({ node, onAction }: Props) {
  const ui = useImperalUI();
  const props = (node.props ?? {}) as Record<string, unknown>;

  const message = typeof props.message === 'string' ? props.message : '';
  const title = typeof props.title === 'string' ? props.title : '';
  const tone = resolveTone(props.variant);
  const action = props.action as UIAction | undefined;
  const actionLabel = typeof props.action_label === 'string' ? props.action_label : '';

  // 0 (or anything non-positive) means "stay until dismissed" — an error the
  // user must actually read should not evaporate while they are reading it.
  const duration =
    typeof props.duration === 'number' && Number.isFinite(props.duration)
      ? props.duration
      : DEFAULT_DURATION;

  const [open, setOpen] = useState(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setOpen(false);
  }, []);

  // Re-arm whenever the server pushes a different toast into the same slot,
  // so a second "Saved" does not inherit the first one's expired timer.
  const identity = `${message}|${title}|${tone}|${duration}`;
  useEffect(() => {
    setOpen(true);
    if (duration <= 0) return;
    timerRef.current = setTimeout(() => setOpen(false), duration);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [identity, duration]);

  if (!open || !message) return null;

  const { box, icon, Icon } = TONES[tone];

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[var(--imp-z-toast)] flex flex-col items-center p-4 sm:items-end"
      // Errors interrupt (assertive); everything else is announced politely.
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      aria-atomic="true"
    >
      <div
        role={tone === 'error' ? 'alert' : 'status'}
        className={[
          'pointer-events-auto flex w-full max-w-[min(92vw,26rem)] items-start gap-2',
          'rounded-lg border px-4 py-3 text-sm shadow-lg',
          box,
        ].join(' ')}
      >
        <Icon aria-hidden="true" className={`mt-0.5 h-4 w-4 shrink-0 ${icon}`} />
        <div className="min-w-0 flex-1">
          {title ? <p className="mb-0.5 font-semibold">{title}</p> : null}
          <p className="leading-relaxed opacity-90 [overflow-wrap:anywhere]">{message}</p>
          {action && actionLabel ? (
            <button
              type="button"
              onClick={() => {
                void (onAction ?? ui.onAction)?.(action);
                dismiss();
              }}
              className="mt-2 font-semibold underline underline-offset-2 hover:opacity-80 focus-ring"
            >
              {actionLabel}
            </button>
          ) : null}
        </div>
        <button
          type="button"
          aria-label={ui.messages.close}
          onClick={dismiss}
          className="icon-btn-sm grid shrink-0 place-items-center opacity-70 hover:opacity-100 focus-ring"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
