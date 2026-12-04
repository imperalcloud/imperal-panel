'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Tooltip from '@/components/chat/Tooltip';
import { useAnchoredPanel } from '@/lib/shell/use-anchored-panel';
import type { UINode, UIAction } from '@/components/declarative/types';
import {
  DEFAULT_TRAY_BADGE_STYLE,
  DEFAULT_TRAY_ICON_COLOR,
  type TrayBadgeStyle,
  type TrayIconColor,
} from '@/lib/ui-contributions';
import { resolveTrayIcon } from './TrayIcon';
import { TrayDropdown } from './TrayDropdown';

interface Props {
  appId: string;
  /** The item's own id within its app -- two items of one app are not the same thing. */
  trayId: string;
  icon: string;
  tooltip?: string;
  badge?: UINode | null;
  panel?: UINode | null;
  /**
   * How the badge value is drawn — declared by the extension, not guessed
   * here. See `TRAY_BADGE_STYLES` in `@/lib/ui-contributions`.
   */
  badgeStyle?: TrayBadgeStyle;
  /**
   * The glyph's RESTING colour, declared in the manifest — the colour it has
   * when its handler expresses no opinion.
   */
  iconColor?: TrayIconColor;
  /**
   * The glyph's colour for THIS reading, straight from the handler's answer.
   *
   * Outranks `iconColor` when set, and that ordering is the point: a manifest
   * cannot know that a balance just hit zero or that no agents are armed. The
   * declaration says what the item looks like at rest; this says what it
   * looks like right now.
   */
  liveIconColor?: string | null;
  onAction?: (action: UIAction) => void;
}

/**
 * Extensions name a badge colour in plain words ('red', 'green', ...); the
 * Panel decides what that means. Mapping onto semantic design-system tokens
 * rather than raw palette classes is what lets an extension's badge follow
 * the active theme instead of pinning one hard-coded shade — and it keeps
 * this file honest against the design-system lint rule.
 */
function getBadgeColor(color?: string): string {
  if (color === 'red') return 'bg-danger';
  if (color === 'green') return 'bg-success';
  if (color === 'blue') return 'bg-primary';
  // 'yellow'/'amber' was missing and fell through to the neutral grey, which
  // is not a cosmetic loss: warning is the ONE state whose whole purpose is to
  // be noticed before it becomes red (a balance running low, a job about to
  // expire). Silently rendering it as "nothing to see" defeated the badge.
  if (color === 'yellow' || color === 'amber') return 'bg-warning';
  return 'bg-surface-3';
}

/**
 * The same colour word, as INK rather than as a pill.
 *
 * A corner badge is a filled disc: the colour is its background and the text
 * on top is always white. An inline badge has no disc — the glyph and the
 * digits ARE the badge, so the colour has to land on the text instead. Same
 * vocabulary ('red' | 'yellow' | ...), same design-system tokens, different
 * surface; without this the inline style would render every value in the
 * default muted grey and a balance about to hit zero would look calm.
 */
function getBadgeTextColor(color?: string): string {
  if (color === 'red') return 'text-danger';
  if (color === 'green') return 'text-success';
  if (color === 'blue') return 'text-primary';
  if (color === 'yellow' || color === 'amber') return 'text-warning';
  // 'gray' and anything unknown: inherit the tray's own muted ink, which is
  // what the platform's built-in counters used for a healthy, unremarkable
  // number. Deliberately NOT a hard grey — it must follow the active theme.
  return '';
}

/**
 * The declared glyph colour, as ink on the icon itself.
 *
 * WHY IT IS A SEPARATE MAP. The badge maps 'red'/'green'/... — the words an
 * author uses for a NUMBER. This maps 'danger'/'success'/... — the words for
 * a STATE. They resolve to the same design tokens on purpose (a danger glyph
 * and a red badge must be the same red), but they are different vocabularies
 * answering different questions, and collapsing them would force an author to
 * describe a state as if it were a colour.
 *
 * 'default' returns nothing so the glyph inherits the strip's own ink —
 * including its hover transition, which a hard-coded class would freeze.
 */
function getIconInk(color?: string | null): string {
  switch (color) {
    case 'primary': return 'text-primary';
    case 'success': return 'text-success';
    case 'warning': return 'text-warning';
    case 'danger': return 'text-danger';
    case 'muted': return 'text-muted';
    default: return '';
  }
}

export function TrayItem({
  appId,
  trayId,
  icon,
  tooltip,
  badge,
  panel,
  badgeStyle = DEFAULT_TRAY_BADGE_STYLE,
  iconColor = DEFAULT_TRAY_ICON_COLOR,
  liveIconColor = null,
  onAction,
}: Props) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  /*
   * A MENU, not a window -- so it stays tethered to the icon, unlike the
   * notification card which is centred. You clicked this specific glyph in a
   * strip of near-identical glyphs; a panel that detached itself to the
   * middle of the screen would lose the one thing that says WHICH icon
   * answered. `bottom` is the natural direction out of a horizontal strip,
   * and the hook flips or clamps it when the room is not there.
   */
  const panelStyle = useAnchoredPanel(open, containerRef, {
    side: 'bottom',
    width: 320,
    maxHeight: 384,
  });

  const Icon = resolveTrayIcon(icon);

  const badgeValue = badge?.props?.value as number | string | undefined;
  const showBadge = badgeValue !== undefined && badgeValue !== 0 && badgeValue !== '';
  const badgeColor = getBadgeColor(badge?.props?.color as string | undefined);

  /**
   * Dismissal, in an effect — which is not a style preference.
   *
   * This used to run during render: a helper component tested `open` and
   * called `document.addEventListener` in its function body, storing the
   * cleanup on a ref. Registering a listener while React is rendering is a
   * side effect in the render phase, and React is explicitly allowed to call
   * a render twice (StrictMode does exactly that in development) or to throw
   * one away entirely under concurrent rendering. Both cases leaked a
   * listener that nothing would ever remove, and neither was cleaned up on
   * unmount, so navigating away from a page with an open dropdown left a
   * handler holding a stale `onClose` alive.
   *
   * `pointerdown` rather than `mousedown` so a tap on a touch device closes
   * the dropdown too, and Escape because a dropdown that traps you is a bug
   * on every platform.
   */
  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  /*
   * EVERY ICON GETS ITS OWN HINT.
   *
   * `tooltip || appId` fell back to the APP's name, so two items published by
   * the same app -- which is the normal case for anything richer than a
   * single glyph -- were both labelled e.g. "billing" and the tray stopped
   * explaining itself. `trayId` is the item's own identity and is always
   * present, so it is the honest fallback: still terse, but never a duplicate.
   *
   * Rendered through our own Tooltip rather than the native `title`
   * attribute. `title` is drawn by the browser: it ignores the design system,
   * appears after a ~1s delay wherever the browser feels like it, and -- the
   * reason it matters here -- is not clamped to anything, so on a tray item
   * near the right edge the hint is drawn partly off-screen. Our Tooltip
   * computes its position against the viewport and clamps it, which is
   * exactly the guarantee asked for.
   *
   * `aria-label` stays: the tooltip is a visual affordance, and a screen
   * reader must not depend on hover.
   */
  const label = tooltip || trayId;

  /* Shared by both shapes below, so a dropdown item and a link item are
     pixel-identical -- the tray must not look assembled from two kinds of
     thing depending on what its author happened to return. */
  /*
   * TWO SHAPES, ONE CONTRACT.
   *
   * 'inline' puts the value on the glyph's own baseline in tabular figures --
   * the shape the platform's hardcoded credit and agent counters had before
   * they moved out to `@ext.tray`. Rendering those as a corner disc squeezed
   * '1.2M' onto a 14px disc and visibly changed something the user reads every
   * day. `tabular-nums` matters more than it looks: without it the whole strip
   * twitches sideways every time a digit changes width.
   *
   * 'corner' stays the default overlay disc: the right shape for a count you
   * act on and clear.
   *
   * `data-tray-badge` is present in BOTH shapes, so anything asserting against
   * the badge keeps finding it whichever style the extension declared.
   */
  const inlineBadge = badgeStyle === 'inline';
  const badgeInk = getBadgeTextColor(badge?.props?.color as string | undefined);

  /*
   * WHICH COLOUR WINS.
   *
   * The live answer outranks the declaration, and the declaration outranks
   * the strip's default. That ordering restores what the hardcoded built-ins
   * did for free: the agent bot was green while agents were armed, the credit
   * mark went amber then red as the balance fell. A manifest cannot know any
   * of that -- only the handler that just read the number does.
   *
   * On an INLINE item the badge already tints the whole group (glyph +
   * digits), so an explicit icon colour must override that, not fight it: a
   * balance whose badge says 'red' and whose glyph says 'danger' has to end
   * up one single red, not two.
   */
  const iconInk = getIconInk(liveIconColor ?? iconColor);

  const face = inlineBadge ? (
    <span className={`flex items-center gap-0.5 ${badgeInk}`}>
      {/* An empty `iconInk` leaves a class-less span, so the glyph inherits
          the strip's ink AND its hover transition exactly as before Ф3.2 --
          a colour of 'default' must be indistinguishable from no colour. */}
      <span className={iconInk}>
        <Icon size={14} aria-hidden />
      </span>
      {showBadge && (
        <span
          data-tray-badge={`${appId}:${trayId}`}
          className="text-[10px] leading-none tabular-nums"
        >
          {badgeValue}
        </span>
      )}
    </span>
  ) : (
    <>
      <span className={iconInk}>
        <Icon size={14} aria-hidden />
      </span>
      {showBadge && (
        <span
          data-tray-badge={`${appId}:${trayId}`}
          className={`absolute -right-0.5 -top-0.5 flex h-[14px] min-w-[14px] items-center justify-center rounded-full px-0.5 text-[9px] font-bold leading-none text-white ${badgeColor}`}
        >
          {badgeValue}
        </span>
      )}
    </>
  );

  const faceClass =
    'relative flex h-6 items-center justify-center rounded-md px-1 sm:px-1.5 text-muted transition-colors hover:bg-surface-2 hover:text-body focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary';

  return (
    <div ref={containerRef} className="relative">
      <Tooltip text={label}>
        {panel ? (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className={faceClass}
            data-tray-item={`${appId}:${trayId}`}
            aria-label={label}
            aria-haspopup="menu"
            aria-expanded={open}
          >
            {face}
          </button>
        ) : (
          /*
           * NO PANEL IS NOT NO BEHAVIOUR.
           *
           * `onClick={() => panel && ...}` rendered a button that did nothing
           * at all when the extension returned only a badge -- and returning
           * only a badge is the COMMON case (a count, a balance: the whole
           * point is the number, not a menu). The user clicked a live-looking
           * icon and the shell ignored them.
           *
           * The built-in this replaced was a link to `/ext/billing`, so the
           * behaviour it must preserve is: take me to the app. An icon in a
           * system tray always leads somewhere.
           */
          <Link
            href={`/ext/${appId}`}
            className={faceClass}
            data-tray-item={`${appId}:${trayId}`}
            aria-label={label}
          >
            {face}
          </Link>
        )}
      </Tooltip>

      {open && panel && <TrayDropdown appId={appId} node={panel} style={panelStyle} onAction={onAction} />}
    </div>
  );
}
