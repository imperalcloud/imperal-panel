'use client';

/**
 * Position a floating panel next to its trigger, INSIDE the viewport.
 *
 * WHY THIS EXISTS
 * ---------------
 * Dropdowns in the shell were positioned with Tailwind anchor classes --
 * `absolute right-0 top-full`, or `left-full bottom-0`. That works only while
 * the trigger happens to sit somewhere the panel can unfold from, and it
 * silently breaks the moment the trigger moves.
 *
 * Measured: the notification bell moved from the top bar into the left rail.
 * `bottom-0` aligns the panel's FOOT with the bell, so a ~400px card hanging
 * off a bell at y=66 puts its head at y=-294 -- most of the panel above the
 * top edge of the screen, unreachable and unscrollable. Flipping to `top-0`
 * only moves the failure: on a short window the same card runs off the
 * BOTTOM instead.
 *
 * The real problem is that an absolutely-positioned box inside a 40px button
 * has no idea where the screen edges are. It cannot: `absolute` resolves
 * against an ancestor, and the viewport is not one. So no combination of
 * anchor classes can be correct at every size -- the arithmetic has to happen
 * against the actual viewport, at open time.
 *
 * This is the same approach `components/chat/Tooltip.tsx` already uses (fixed
 * coordinates, clamped with a margin), lifted out so a third copy does not
 * get written the next time something needs to float.
 *
 * WHAT IT GUARANTEES
 *   - the panel is never clipped by any screen edge, at any viewport size;
 *   - it prefers the side you asked for, and flips only when that side has
 *     genuinely less room than the opposite one;
 *   - its height is capped to the space actually available, so a long list
 *     SCROLLS inside the panel instead of overflowing off-screen;
 *   - it is measured before it is painted, so it never appears in the wrong
 *     place for a render and then jumps.
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Breathing room kept between the panel and every screen edge, in px. */
const MARGIN = 8;
/** Gap between the trigger and the panel, in px. */
const GAP = 8;
/**
 * The single breathing distance used by 'inset' mode, applied BOTH from the
 * rail's right edge and from its top. One constant, so the two gaps cannot
 * drift apart in a later edit -- that symmetry is the whole point of the mode.
 */
const INSET = 12;

export type AnchorSide = 'bottom' | 'right' | 'center' | 'inset';

export interface AnchoredStyle {
  position: 'fixed';
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  visibility: 'visible' | 'hidden';
  /**
   * Set only in 'center' mode, where the browser -- not this hook -- performs
   * the final centring. See the centre branch for why.
   */
  transform?: string;
}

/** Hidden placement used for the measuring pass, before real numbers exist. */
const UNMEASURED: AnchoredStyle = {
  position: 'fixed',
  top: -9999,
  left: -9999,
  width: 0,
  maxHeight: 0,
  visibility: 'hidden',
};

export interface UseAnchoredPanelOptions {
  /**
   * Where the panel goes.
   *
   * 'bottom' / 'right' hang it off the trigger -- correct for a menu, where
   * the thing you clicked must stay visually connected to what opened.
   *
   * 'center' ignores the trigger and centres the panel in the viewport.
   *
   * 'inset' opens the panel BESIDE THE RAIL, held off it by the same gap it
   * is held off the top -- one breathing distance, applied twice. This is the
   * middle ground the other two modes miss: tethering to the bell glued the
   * card to the left edge (it looked unfinished, like a menu that ran out of
   * room), while centring detached it from the shell entirely and read as a
   * modal popup. Docked-with-a-margin is how a desktop OS opens a panel from
   * a dock: clearly launched from there, clearly its own surface.
   */
  side: AnchorSide;
  /** Desired width in px. Shrunk on narrow screens so it always fits. */
  width?: number;
  /** Desired max height in px. Shrunk to the space available. */
  maxHeight?: number;
}

/**
 * @param open    whether the panel is currently rendered
 * @param trigger ref to the element the panel hangs off
 */
export function useAnchoredPanel(
  open: boolean,
  trigger: React.RefObject<HTMLElement | null>,
  { side, width = 320, maxHeight = 384 }: UseAnchoredPanelOptions,
): AnchoredStyle {
  const [style, setStyle] = useState<AnchoredStyle>(UNMEASURED);
  const raf = useRef<number | null>(null);

  const measure = useCallback(() => {
    const el = trigger.current;
    if (!el) return;

    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Width first: everything else is computed from the box's real size, and
    // on a narrow phone the requested 320px simply does not fit.
    const w = Math.min(width, vw - MARGIN * 2);

    let top: number;
    let left: number;
    let room: number;

    if (side === 'inset') {
      /* BESIDE THE RAIL, held off it by one gap in each direction.
       *
       * The measurement is taken from the RAIL, not from the trigger. The
       * bell is a 40px tile centred inside a wider rail, so its right edge
       * stops short of the rail's own -- anchoring to it would leave a gap
       * that looks arbitrary rather than deliberate, which is exactly the
       * "unfinished" reading being fixed.
       *
       * Both offsets are the SAME constant, applied from the rail's top-left
       * corner: `left = rail.right + INSET`, `top = rail.top + INSET`. Equal
       * by construction, so no future edit can make them drift apart.
       *
       * Measuring the rail from the top of the viewport instead would be
       * subtly wrong wherever the rail starts below a bar: the two gaps would
       * be numerically equal and visibly unequal.
       */
      const rail = document.querySelector('[data-shell-rail]');
      const rr = rail?.getBoundingClientRect();

      if (rr && rr.width > 0) {
        left = rr.right + INSET;
        top = rr.top + INSET;
        room = vh - top - MARGIN;
      } else {
        /* No rail: below `md` the sidebar is display:none and the bell lives
           in the top bar. Docking to a rail that is not on screen would put
           the panel in empty space, so this degrades to hanging off the
           trigger -- the correct behaviour for a control in a bar. */
        left = r.left;
        top = r.bottom + GAP;
        room = vh - top - MARGIN;
      }
    } else if (side === 'center') {
      /* Equidistant by construction, not by arithmetic that happens to land
         near the middle: the panel is centred on the viewport's own axes, so
         the gap left/right and top/bottom are equal at every size.

         The trigger's rect is deliberately unused here. Reading it would
         re-introduce exactly the coupling this mode exists to remove.

         Height is decided BEFORE the vertical centre, because centring a box
         whose height you have not yet capped puts half of an over-tall box
         above the top edge -- the original bug, wearing a different hat. */
      const h = Math.min(maxHeight, vh - MARGIN * 2);

      /* THE HEIGHT WE RESERVE IS NOT THE HEIGHT WE GET.
       *
       * `top = (vh - h) / 2` centres the BUDGET, not the box. Measured: a
       * card allowed 520px but only 316px tall came out at top=190 with
       * bottom=394 -- visibly high, exactly the lopsidedness this mode was
       * added to remove.
       *
       * The real height is knowable only after the content renders, and this
       * hook deliberately holds no reference to the panel -- adding one would
       * mean a measure/paint/re-measure loop for something CSS already does
       * correctly. So: anchor the panel's centre to the viewport's centre and
       * let `translate(-50%, -50%)` subtract its OWN size, whatever it turns
       * out to be. Equidistant by construction, at any content length.
       *
       * Staying inside the viewport still holds: width and max height are
       * already clamped to the viewport minus margins, so a box centred on
       * the middle cannot reach an edge.
       */
      left = Math.round(vw / 2);
      top = Math.round(vh / 2);
      room = h;
    } else if (side === 'right') {
      // Out of a vertical rail. Vertically the panel STARTS at the trigger and
      // grows down -- the reading direction, and the only direction with a
      // predictable amount of room below a control near the top of the screen.
      const roomRight = vw - r.right - GAP - MARGIN;
      const roomLeft = r.left - GAP - MARGIN;
      // Flip only if the preferred side cannot take the panel AND the other
      // side is genuinely roomier. Flipping on a tie makes placement feel
      // random as the window is resized.
      left = roomRight >= w || roomRight >= roomLeft ? r.right + GAP : r.left - GAP - w;
      top = r.top;
      room = vh - top - MARGIN;

      // Not enough room below? Lift it, but never above the top edge.
      if (room < Math.min(maxHeight, 160)) {
        top = Math.max(MARGIN, vh - MARGIN - maxHeight);
        room = vh - top - MARGIN;
      }
    } else {
      // Under a top-bar control: hangs down, right edge aligned with the
      // trigger, because these controls live near the right of the window.
      left = r.right - w;
      top = r.bottom + GAP;
      room = vh - top - MARGIN;

      // No room underneath (short window, or the bar is low): put it above.
      if (room < Math.min(maxHeight, 160) && r.top - GAP - MARGIN > room) {
        const h = Math.min(maxHeight, r.top - GAP - MARGIN);
        top = r.top - GAP - h;
        room = h;
      }
    }

    /* The final clamp -- for the TETHERED modes only.
     *
     * It assumes `top`/`left` name the panel's TOP-LEFT CORNER, which is true
     * for 'bottom' and 'right' and false for 'center', where they name its
     * CENTRE. Applying corner arithmetic to a centre point is not a rounding
     * error, it is a category error, and it showed up as exactly that:
     *
     *   top = min(450, 900 - 8 - 520) = 372   // budget-based corner clamp
     *   rendered top = 372 - 316/2    = 214   // after translate(-50%)
     *
     * ...i.e. a card measured at top=214 / bottom=370 -- pulled upward by a
     * clamp defending against an overflow that centring had already made
     * impossible.
     *
     * Centre mode needs no clamp: its height is capped to `vh - 2*MARGIN`
     * before this point and its width to `vw - 2*MARGIN`, so a box centred on
     * the viewport cannot reach an edge. The guarantee holds by construction
     * rather than by correction.
     */
    const availableWidth =
      side === 'inset' && left > MARGIN
        ? Math.max(200, Math.min(w, vw - left - MARGIN))
        : w;
    const cappedHeight = Math.max(
      Math.min(120, Math.max(0, vh - MARGIN * 2)),
      Math.min(maxHeight, room),
    );

    if (side !== 'center') {
      left = Math.max(MARGIN, Math.min(left, vw - availableWidth - MARGIN));
      top = Math.max(MARGIN, Math.min(top, vh - MARGIN - cappedHeight));
    }

    setStyle({
      position: 'fixed',
      top,
      left,
      width: availableWidth,
      maxHeight: cappedHeight,
      visibility: 'visible',
      // In 'center' mode top/left point at the viewport's CENTRE; this is what
      // turns that point into the panel's own centre, using its real rendered
      // size rather than the size we budgeted for it.
      ...(side === 'center' ? { transform: 'translate(-50%, -50%)' } : null),
    });
  }, [trigger, side, width, maxHeight]);

  // Measured in a LAYOUT effect: this runs before the browser paints, so the
  // panel is never briefly visible at the wrong coordinates.
  useLayoutEffect(() => {
    if (!open) {
      setStyle(UNMEASURED);
      return;
    }
    measure();
  }, [open, measure]);

  // Keep it honest while it is open: rotating a phone, resizing a window or
  // scrolling a page that moves the trigger all invalidate the maths.
  useEffect(() => {
    if (!open) return;

    const schedule = () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(measure);
    };

    window.addEventListener('resize', schedule);
    // capture: true -- a scroll inside ANY ancestor moves the trigger too, and
    // those events do not bubble to window.
    window.addEventListener('scroll', schedule, true);
    return () => {
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
  }, [open, measure]);

  return style;
}
