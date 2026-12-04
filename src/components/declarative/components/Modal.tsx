'use client';

/**
 * Modal — the declarative overlay window extensions open on top of a panel.
 *
 * WHY THIS FILE EXISTS (2026-08-15, owner call):
 * The SDK primitive used to be called `ui.Dialog`, which is simply the wrong
 * word: in every UI vocabulary this thing is a MODAL WINDOW. "Dialog" is the
 * native browser <dialog>/window.confirm concept, and calling our overlay that
 * confused everyone reading the SDK. The primitive is now `ui.Modal`, and
 * `ui.Dialog` stays alive purely as a deprecated alias so no shipped
 * extension breaks.
 *
 * It also FIXES the overlay itself. @imperal/ui-kit ships DDialog, whose panel
 * is hard-coded to `max-w-[min(100vw,32rem)]` with no way to ask for anything
 * else — that is bug #9 in the platform bug sweep ("center-overlay panels have
 * no width control"). @imperal/ui-kit is installed from its external git tag
 * with no editable source tree in this repo, so it is not patched directly here.
 * Instead we register our own component for the EXACT-CASE keys "Modal" and
 * "Dialog".
 *
 * That is safe by construction, given ui-kit's own registry:
 *
 *     registerComponent(type, c) -> registry.set(type, c)
 *     getComponent(type)         -> registry.get(type) || registry.get(type.toLowerCase())
 *     registerAllComponents()    -> only ever writes LOWERCASE keys ("dialog")
 *
 * Exact case is looked up FIRST, and ui-kit only ever writes lowercase keys, so
 * registering "Dialog"/"Modal" wins without overwriting anything: ui-kit's
 * "dialog" entry stays untouched as a fallback. The SDK emits UINode.type
 * "Modal" (new) or "Dialog" (legacy) — both land here.
 *
 * What this fixes versus ui-kit's DDialog:
 *   1. size / max_width          — sm|md|lg|xl|full, or any CSS length.
 *                                  md == 32rem, so legacy Dialogs are
 *                                  pixel-identical to before.
 *   2. real small-screen support — full-bleed bottom sheet under `sm`, with
 *                                  safe-area inset for the home indicator, and
 *                                  dvh units so mobile browser chrome cannot
 *                                  clip the footer.
 *   3. empty label hides button  — DDialog defaults labels with `= ui.messages.
 *                                  confirm`, which only triggers on undefined,
 *                                  so a deliberate confirm_label="" rendered an
 *                                  EMPTY BLUE BUTTON. youtube-studio-hub does
 *                                  exactly that on two panels today. Here an
 *                                  empty string means "no button", and a modal
 *                                  left with no buttons drops its footer
 *                                  entirely instead of showing an empty bar.
 *   4. `open` prop is honoured   — DDialog ignores it (useState(true)).
 *   5. tidy content              — header and footer stay put, only the body
 *                                  scrolls (overscroll contained), long titles
 *                                  wrap to two lines instead of truncating.
 *   6. Esc + focus trap + scroll lock, and focus returns to the element that
 *      opened the modal.
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  renderChildren,
  useImperalUI,
  type UIAction,
  type UINode,
} from '@imperal/ui-kit';

/** Named sizes -> max inline width. `md` matches the old hard-coded 32rem. */
const SIZE_MAP: Record<string, string> = {
  xs: '20rem',
  sm: '24rem',
  md: '32rem',
  lg: '42rem',
  xl: '56rem',
  '2xl': '72rem',
  full: '100%',
};

function resolveMaxWidth(size: unknown, maxWidth: unknown): string {
  // An explicit max_width always wins and may be any CSS length ("40rem", "600px", "80%").
  if (typeof maxWidth === 'string' && maxWidth.trim()) return maxWidth.trim();
  if (typeof size === 'string') {
    const key = size.trim().toLowerCase();
    if (key in SIZE_MAP) return SIZE_MAP[key];
    // Unknown but CSS-looking value ("38rem") is passed through rather than
    // silently reset to md — extensions should not have to know our enum.
    if (/^\d/.test(key)) return key;
  }
  return SIZE_MAP.md;
}

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

type Props = { node: UINode; onAction?: (action: UIAction) => void | Promise<void> };

export default function DModal({ node, onAction }: Props) {
  const ui = useImperalUI();
  const props = (node.props ?? {}) as Record<string, unknown>;

  const title = typeof props.title === 'string' ? props.title : '';
  const subtitle = typeof props.subtitle === 'string' ? props.subtitle : '';
  const content = props.content as UINode | string | undefined;
  const children = props.children as UINode | UINode[] | undefined;
  const onConfirm = props.on_confirm as UIAction | undefined;
  const onClose = props.on_close as UIAction | undefined;

  // `destructive` marks a one-way door — delete, purge, revoke. A stray click
  // on the backdrop must never be able to LOOK like a decision on
  // "permanently delete 15,769 rows", so it forces dismissible off and tints
  // the confirm button with the danger colour. Only an explicit button closes it.
  const destructive = props.destructive === true;
  const dismissible = destructive ? false : props.dismissible !== false;

  // Empty string is a DELIBERATE "no button" (see header note #3); only
  // undefined falls back to the localized default.
  const confirmLabel =
    props.confirm_label === undefined ? ui.messages.confirm : String(props.confirm_label);
  const cancelLabel =
    props.cancel_label === undefined ? ui.messages.cancel : String(props.cancel_label);
  const showConfirm = confirmLabel !== '';
  const showCancel = cancelLabel !== '';
  const hasFooter = showConfirm || showCancel;
  // A header with no title, no subtitle and no close button would just be an
  // empty bordered strip — drop it instead.
  const hasHeader = Boolean(title || subtitle || dismissible);

  const [open, setOpen] = useState(props.open !== false);
  const titleId = useId();
  const subtitleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<Element | null>(null);

  const maxWidth = useMemo(
    () => resolveMaxWidth(props.size, props.max_width),
    [props.size, props.max_width],
  );

  // Follow the server when it re-renders the panel with a different `open`.
  useEffect(() => {
    setOpen(props.open !== false);
  }, [props.open]);

  const close = useCallback(() => {
    setOpen(false);
    if (onClose && onAction) void onAction(onClose);
  }, [onClose, onAction]);

  // Remember who opened us so focus can go home on close.
  useEffect(() => {
    if (open) openerRef.current = document.activeElement;
  }, [open]);

  // Lock background scroll while open. `ui.contained` means the host embeds the
  // panel inside its own layout, where hijacking body scroll would be rude.
  useEffect(() => {
    if (!open || ui.contained) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, ui.contained]);

  // Esc to dismiss + a focus trap, so keyboard users cannot tab out into the
  // page behind the overlay.
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    panel?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        e.stopPropagation();
        close();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
      if (items.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      const opener = openerRef.current;
      if (opener instanceof HTMLElement) opener.focus?.();
    };
  }, [open, dismissible, close]);

  if (!open) return null;

  const body = children ?? content;

  return (
    <div
      className="fixed inset-0 z-[var(--imp-z-modal)] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4 md:p-6"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && dismissible) close();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={subtitle ? subtitleId : undefined}
        aria-label={title ? undefined : 'Modal'}
        style={{ maxWidth }}
        className={[
          'glass-panel-elevated animate-spring-pop flex w-full flex-col overflow-hidden outline-none',
          // Mobile: a bottom sheet that may use the full height, minus the
          // safe-area inset so the footer clears the home indicator.
          'max-h-[calc(100dvh-env(safe-area-inset-top))] rounded-b-none',
          // sm+: a centred window that never eats the whole viewport.
          'sm:max-h-[min(90dvh,52rem)] sm:rounded-b-xl',
        ].join(' ')}
      >
        {/* Header — fixed; the body scrolls under it. Dropped entirely when
            there is nothing to put in it (no title, no subtitle, and no close
            button), rather than rendering an empty bordered strip. */}
        {hasHeader ? (
        <div className="flex min-h-12 shrink-0 items-start justify-between gap-3 border-b border-hair px-4 py-3">
          <div className="min-w-0 flex-1">
            {title ? (
              <h3
                id={titleId}
                className="min-w-0 break-words text-sm font-semibold leading-snug text-body [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2] overflow-hidden"
              >
                {title}
              </h3>
            ) : null}
            {subtitle ? (
              <p id={subtitleId} className="mt-0.5 break-words text-xs leading-snug text-muted">
                {subtitle}
              </p>
            ) : null}
          </div>
          {dismissible ? (
            <button
              type="button"
              aria-label={ui.messages.close}
              onClick={close}
              className="icon-btn-sm grid shrink-0 place-items-center text-muted hover:bg-raised focus-ring"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        ) : null}

        {/* Body — the only scrolling region. overscroll-contain stops the page
            behind from scrolling once the modal hits its end. */}
        {body ? (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
            {typeof body === 'object'
              ? renderChildren(Array.isArray(body) ? body : [body], onAction)
              : <p className="text-sm leading-relaxed text-body">{String(body)}</p>}
          </div>
        ) : null}

        {/* Footer — dropped entirely when both labels are blank, instead of
            rendering an empty bar with an empty blue button (see note #3). */}
        {hasFooter ? (
          <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-hair px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:flex-row sm:justify-end sm:pb-3">
            {showCancel ? (
              <button
                type="button"
                onClick={close}
                className="btn-shape btn-pad-md border border-default bg-transparent text-body hover:bg-raised focus-ring"
              >
                {cancelLabel}
              </button>
            ) : null}
            {showConfirm ? (
              <button
                type="button"
                onClick={() => {
                  if (onConfirm) void (onAction ?? ui.onAction)?.(onConfirm);
                  close();
                }}
                className={
                  destructive
                    ? 'btn-shape btn-pad-md bg-danger text-white hover:bg-danger/90 focus-ring'
                    : 'btn-shape btn-pad-md bg-primary hover:bg-primary-hover focus-ring'
                }
              >
                {confirmLabel}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
