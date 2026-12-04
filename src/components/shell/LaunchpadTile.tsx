'use client';

import { useEffect, useState } from 'react';
import { Check, Download, Loader2, Pin, PinOff, Trash2 } from 'lucide-react';
import AppIcon from '@/components/AppIcon';
import { MAX_PINNED } from '@/lib/pinned-apps';
import { installLabel, pricingPill } from '@/lib/marketplace-pricing';
import type { StoreApp } from '@/lib/shell/use-marketplace-search';

/**
 * The two kinds of tile the launchpad draws.
 *
 * They live here rather than inside AppLaunchpad for the reason the whole
 * shell was just split up: the launchpad's job is the keyboard model, the
 * focus trap and the layout. What a tile looks like is a different job, and
 * two of them in one file is how a 271-line component becomes a 600-line one.
 */

/** Shared render so an owned app and a store app are the same object on the
 *  grid -- same size, same rhythm, only the affordance differs.
 *
 *  THE ACTION BUTTON IS ABSOLUTELY POSITIONED, SO THE CARD RESERVES ITS ROW.
 *
 *  Previously it did not, and the collision was structural rather than
 *  occasional: the button is pinned to the bottom edge, the name above it is
 *  free to take two lines, and a two-line name in a 3-column phone layout
 *  ran straight underneath it. The text was still there, just covered -- the
 *  worst kind of layout bug, because it looks like a rendering glitch.
 *
 *  `pb-10` is that button's own height (h-7) plus its inset (bottom-1.5) plus
 *  breathing room. Nothing can overlap a space that was never available.
 */
function TileFrame({
  active,
  reserveAction,
  onClick,
  onMouseEnter,
  children,
}: {
  active: boolean;
  /** Leave room at the foot for an overlaid action button. */
  reserveAction?: boolean;
  onClick: () => void;
  onMouseEnter: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      /* `sm:pb-*` is NOT redundant. `sm:p-3` sets padding on ALL sides and, being
         a later rule in the generated sheet at equal specificity, it silently
         overrode the bottom reserve from 640px up: the foot measured 12px
         where 40px was intended. The reserve has to be restated at the same
         breakpoint to survive. */
      className={`w-full h-full flex flex-col items-center gap-1.5 rounded-xl border p-2.5 text-center transition-all sm:p-3 ${
        reserveAction ? 'pb-10 sm:pb-10' : 'pb-3 sm:pb-3'
      } ${
        active
          ? 'border-primary bg-surface-2'
          : 'border-transparent hover:border-hair hover:bg-surface-2'
      }`}
    >
      {children}
    </button>
  );
}

/**
 * The app name, on a fixed two-line plot of land.
 *
 * `line-clamp-2` alone caps the text but does not RESERVE the second line, so
 * a grid mixing one- and two-line names had every tile's icon at a different
 * height -- the ragged look that reads as "broken" long before anyone works
 * out why. A fixed min-height makes every tile identical whatever the name
 * does, and `break-words` stops an unbroken identifier (a long app slug) from
 * pushing the column wider than its share of the grid.
 */
/**
 * The tile's THIRD ROW, and the reason both grids line up.
 *
 * A store tile carries a badge here ("Installed", a price). An installed tile
 * has nothing to say -- but it must still occupy the row, because the hover
 * action is an OVERLAY pinned to the foot of the tile, and what it overlays
 * has to be this strip rather than the app's name.
 *
 * Measured before the fix: store tiles were 126px and My apps tiles 102px, so
 * the same `bottom-1.5` button sat 22px higher and landed on top of a
 * two-line name. `reserveAction`'s `pb-10` was supposed to prevent exactly
 * that and never applied -- `sm:p-3` is a later rule at the same specificity,
 * so from 640px up it wins and the padding measured 12px, not 40px. The store
 * looked correct only because the badge happened to hold the space open.
 *
 * One row, declared once, used by both tiles: the alignment is now a shared
 * fact instead of a coincidence that held on one tab.
 */
function TileMeta({ children }: { children?: React.ReactNode }) {
  return (
    <span
      className="flex h-4 w-full items-center justify-center"
      aria-hidden={children ? undefined : true}
    >
      {children}
    </span>
  );
}

/**
 * What the reserved row SAYS on an installed tile.
 *
 * The row exists for geometry (see TileMeta) and used to be blank, which left
 * a visible gap under every name doing nothing. Filling it with the app's
 * standing turns dead space into the one fact the tile cannot otherwise show:
 * whether this is the platform's own app, something you installed, or
 * something of YOURS that the Marketplace has never seen.
 *
 * Order matters. `system` wins outright: a platform app is a platform app
 * regardless of any registry row behind it, and calling admin or billing
 * "Unpublished" because it is not for sale would be nonsense. Everything else
 * is read from the developer registry, which is the only authoritative source
 * for it -- see /api/me/developer-apps for why it is not inferred from the
 * catalog.
 */
function statusBadge(isSystem: boolean, devStatus?: string): {
  label: string;
  tone: string;
  title: string;
} {
  if (isSystem) {
    return {
      label: 'System',
      tone: 'text-subtle border-hair',
      title: 'Part of the platform -- always available, cannot be removed',
    };
  }
  switch (devStatus) {
    case 'draft':
      return {
        label: 'Unpublished',
        tone: 'text-warning border-warning/40 bg-warning/10',
        title: 'Yours, still in your sandbox -- not on the Marketplace yet',
      };
    case 'pending_review':
      return {
        label: 'In review',
        tone: 'text-primary border-primary/40 bg-primary/10',
        title: 'Yours, submitted to the Marketplace and awaiting review',
      };
    case 'suspended':
      return {
        label: 'Suspended',
        tone: 'text-danger border-danger/40 bg-danger/10',
        title: 'Yours, taken off the Marketplace',
      };
    case 'active':
      return {
        label: 'Published',
        tone: 'text-success border-success/40 bg-success/10',
        title: 'Yours, live on the Marketplace',
      };
    default:
      return {
        label: 'Installed',
        tone: 'text-subtle border-hair',
        title: 'Installed from the Marketplace',
      };
  }
}

function TileName({ children }: { children: React.ReactNode }) {
  return (
    <span
      data-testid="tile-name"
      className="flex min-h-[1.9rem] w-full items-start justify-center text-[11px] leading-[0.95rem] text-muted"
    >
      <span className="line-clamp-2 break-words">{children}</span>
    </span>
  );
}

export interface InstalledTileProps {
  appId: string;
  displayName: string;
  active: boolean;
  isPinned: boolean;
  atCap: boolean;
  /** Platform apps cannot be removed -- no bin is offered for them. */
  isSystem?: boolean;
  /**
   * This app's row in the CALLER's own developer registry, when they have one:
   * 'draft' | 'pending_review' | 'active' | 'suspended'. Undefined for the
   * ordinary case -- an app someone installed but does not publish.
   */
  devStatus?: string;
  busy?: boolean;
  onOpen: () => void;
  onHover: () => void;
  onTogglePin: () => void;
  /** Absent when removal is not available for this app. */
  onRemove?: () => void;
}

/**
 * An app the user already has: tap to open, pin badge to dock it.
 *
 * THE PIN USED TO BE UNREACHABLE ON TOUCH. It was `opacity-0
 * group-hover:opacity-100` -- revealed by a hover that a finger cannot
 * perform, so on a phone the badge existed, occupied space, and could never
 * be seen or pressed. Pinning was a desktop-only feature by accident.
 *
 * The fix is a breakpoint, not a touch sniff: always visible below `md`,
 * hover-revealed above it. No navigator probing, no hydration mismatch, and
 * it stays correct on a touchscreen laptop, where both inputs are real.
 */
export function InstalledTile({
  appId, displayName, active, isPinned, atCap, isSystem, devStatus, busy,
  onOpen, onHover, onTogglePin, onRemove,
}: InstalledTileProps) {
  const [armed, setArmed] = useState(false);
  const removable = Boolean(onRemove) && !isSystem;
  const badge = statusBadge(Boolean(isSystem), devStatus);

  // Same three-second disarm as the store tile: an armed Remove left under the
  // pointer is a trap for the next click.
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  return (
    <div data-testid="tile-wrap-installed" className="relative group h-full">
      {/* The action row is reserved on EVERY tile, system apps included, so a
          grid mixing removable and permanent apps keeps one uniform tile
          height. An empty reserved strip is invisible; a missing one is a
          visibly ragged row. */}
      <TileFrame active={active} reserveAction onClick={onOpen} onMouseEnter={onHover}>
        <AppIcon appId={appId} displayName={displayName} className="w-9 h-9" />
        <TileName>{displayName}</TileName>
        {/* The strip the Remove button overlays -- and, until the pointer is
            on the tile, the app's standing. */}
        <TileMeta>
          <span
            data-testid="tile-status"
            title={badge.title}
            className={`text-[9.5px] leading-none px-1.5 py-0.5 rounded-full border ${badge.tone}`}
          >
            {badge.label}
          </span>
        </TileMeta>
      </TileFrame>

      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onTogglePin(); }}
        disabled={!isPinned && atCap}
        title={
          isPinned ? 'Unpin from sidebar'
          : atCap ? `Sidebar is full (${MAX_PINNED} max)`
          : 'Pin to sidebar'
        }
        aria-label={
          isPinned
            ? `Unpin ${displayName} from sidebar`
            : `Pin ${displayName} to sidebar`
        }
        className={`absolute top-1 right-1 grid place-items-center h-7 w-7 rounded-md transition-all disabled:opacity-30 disabled:cursor-not-allowed ${
          isPinned
            ? 'text-primary opacity-100'
            : 'text-subtle opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 hover:text-body'
        }`}
      >
        {isPinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
      </button>

      {/* Remove, in the SAME place and with the SAME two-step gesture as the
          store tile's. One grid, one vocabulary: the strip along the foot is
          always "the thing this tile can do to itself", the corner is always
          the pin. Nothing here is hidden behind a menu, and nothing
          destructive happens on a single click. */}
      {removable && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (armed) { setArmed(false); onRemove?.(); }
            else setArmed(true);
          }}
          disabled={busy}
          aria-label={
            armed
              ? `Confirm removing ${displayName}`
              : `Remove ${displayName}`
          }
          className={`absolute inset-x-1.5 bottom-1.5 grid h-7 place-items-center rounded-lg text-[11px] font-medium transition-all disabled:opacity-60 ${
            armed
              ? 'bg-danger text-on-primary opacity-100'
              : 'border border-hair bg-surface-3 text-muted opacity-100 hover:text-body focus:opacity-100 md:opacity-0 md:group-hover:opacity-100'
          }`}
        >
          {busy ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <span className="inline-flex items-center gap-1">
              <Trash2 className="w-3 h-3" />
              {armed ? 'Remove?' : 'Remove'}
            </span>
          )}
        </button>
      )}
    </div>
  );
}

export interface StoreTileProps {
  app: StoreApp;
  active: boolean;
  busy: boolean;
  justInstalled: boolean;
  /** True when the user already owns this app. */
  installed: boolean;
  onOpenDetail: () => void;
  onHover: () => void;
  onInstall: () => void;
  onUninstall: () => void;
}

/**
 * A marketplace app -- owned or not.
 *
 * WHY OWNED APPS ARE HERE AT ALL. They used to be subtracted from the catalog,
 * so the store showed "what is left for you to buy" while calling itself the
 * marketplace. Searching for an app you already had returned nothing, which
 * reads as "we do not have it" rather than "you have it". Now every app is
 * listed and ownership is a STATE of the tile: a green Installed badge, an
 * Open action, and a way back out.
 *
 * REMOVING TAKES TWO TAPS. The button says Installed; pressing it arms a
 * Remove confirmation that reverts after three seconds. Uninstalling is
 * destructive and this grid is dense -- a single mis-tap in a 6-column layout
 * must not be able to delete an integration. The same reason install is one
 * tap and purchase is not.
 *
 * WHAT THE PRICE SAYS is decided by @/lib/marketplace-pricing, the same module
 * the storefront card uses, so the launcher and the marketplace can never
 * quote different prices for the same app.
 */
export function StoreTile({
  app, active, busy, justInstalled, installed, onOpenDetail, onHover, onInstall, onUninstall,
}: StoreTileProps) {
  const [armed, setArmed] = useState(false);
  const pill = pricingPill(app.pricing_model, app.price_range);
  const label = installLabel(false, app.pricing_model, app.pricing_config);
  const oneTap = pill.free || app.pricing_model === 'per_action';
  const owned = installed || justInstalled;

  // Disarm on its own. An armed Remove left sitting under the pointer is a
  // trap for the next click; three seconds is long enough to decide and short
  // enough that it is never still armed when you come back to the grid.
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  // Ownership changing under an armed button (an uninstall completing, or the
  // grid re-ranking) must not leave the next tile armed.
  useEffect(() => { setArmed(false); }, [owned, app.app_id]);

  return (
    <div data-testid="store-tile" className="relative group h-full">
      <TileFrame active={active} reserveAction onClick={onOpenDetail} onMouseEnter={onHover}>
        {/* `flex`, not a bare block. A block wraps the icon in a LINE BOX, and
            the line box's descender space made this row 42px where the icon
            is 36 -- so store tiles measured 154px against My apps' 148 for no
            visible reason. It only mattered once cross-tab results started
            drawing store tiles directly beneath installed ones. */}
        <div className="relative flex">
          <AppIcon appId={app.app_id} displayName={app.display_name} className="w-9 h-9" />
          {owned && (
            <span
              className="absolute -right-1 -top-1 grid h-3.5 w-3.5 place-items-center rounded-full bg-success text-on-primary ring-2 ring-surface-1"
              aria-hidden
            >
              <Check className="h-2.5 w-2.5" />
            </span>
          )}
        </div>
        <TileName>{app.display_name}</TileName>
        {/* Same reserved row as the installed tile -- see TileMeta. */}
        <TileMeta>
          <span
            data-testid={owned ? 'tile-installed' : 'tile-price'}
            className={`text-[9.5px] leading-none px-1.5 py-0.5 rounded-full border ${
              owned
                ? 'text-success border-success/40 bg-success/10'
                : pill.free
                  ? 'text-subtle border-hair'
                  : 'text-primary border-primary/40 bg-primary/10'
            }`}
          >
            {owned ? 'Installed' : pill.label}
          </span>
        </TileMeta>
      </TileFrame>

      {/* The action. Visible at rest on touch (same reason as the pin badge),
          hover-revealed on pointer devices so the grid stays calm. */}
      <button
        data-testid="tile-action"
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (owned) {
            if (armed) { setArmed(false); onUninstall(); }
            else setArmed(true);
            return;
          }
          oneTap ? onInstall() : onOpenDetail();
        }}
        disabled={busy}
        aria-label={
          owned
            ? (armed ? `Confirm removing ${app.display_name}` : `Uninstall ${app.display_name}`)
            : `${label} ${app.display_name}`
        }
        className={`absolute inset-x-1.5 bottom-1.5 h-7 grid place-items-center rounded-lg text-[11px] font-medium transition-all disabled:opacity-60 ${
          armed
            ? 'bg-danger text-on-primary opacity-100'
            : owned
              ? 'bg-surface-3 text-muted border border-hair opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 hover:text-body'
              : 'bg-primary text-on-primary hover:bg-primary-hover opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100'
        }`}
      >
        {busy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : armed ? (
          <span className="inline-flex items-center gap-1"><Trash2 className="w-3 h-3" /> Remove?</span>
        ) : owned ? (
          /* THE BUTTON NAMES THE ACTION, THE BADGE NAMES THE STATE.
             It used to read "Installed" -- the same word as the badge three
             pixels above it -- so hovering an owned app revealed a control
             that restated what you already knew and never said what pressing
             it would do. You had to press an unlabelled-in-effect button to
             find out it removes the app. Now the tile says Installed, and the
             thing you can DO says Uninstall. */
          <span className="inline-flex items-center gap-1"><Trash2 className="w-3 h-3" /> Uninstall</span>
        ) : (
          <span className="inline-flex items-center gap-1">
            {oneTap && <Download className="w-3 h-3" />}{label}
          </span>
        )}
      </button>
    </div>
  );
}
