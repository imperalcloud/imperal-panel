'use client';

import { BrandLogo } from '@/components/brand/ImperalMark';
import Tooltip from '@/components/chat/Tooltip';

/**
 * The Start button: the foot of the rail, and the one door to everything.
 *
 * A ZONE THAT ALIGNS, A TILE THAT INVITES
 * ---------------------------------------
 * These are two different jobs, and this component keeps them separate on
 * purpose:
 *
 *   THE ZONE  is exactly as tall as the composer beside it, via the
 *             `--imp-composer-h` property the composer publishes (see
 *             ChatInput). That is what keeps the bottom of the window reading
 *             as ONE line while the field grows with a long prompt.
 *   THE TILE  is a square with rounded corners, centred inside that zone.
 *
 * The first version made the whole zone the button: a full-bleed rectangle.
 * It aligned perfectly and people disliked it on sight -- a wall-to-wall slab
 * of primary colour in the corner reads as a banner, not as something you
 * press. A raised square the size of your fingertip reads as a key. Keeping
 * the zone invisible but exactly composer-tall means we get the alignment
 * AND the affordance, instead of trading one for the other.
 *
 * WHY THE TILE LOOKS RAISED. Three cheap layers, no images: a vertical
 * gradient (light at the top, as if lit from above), a hairline of white
 * along the top edge (the lit rim), and a soft drop shadow underneath. On
 * hover it lifts a pixel and the shadow deepens; on press it returns to the
 * surface. The colours are all keyed to `--imp-color-primary` via colour-mix,
 * so a rebrand or a light/dark switch moves the whole thing together.
 *
 * The radius is the one hardcoded value here, and deliberately: measured,
 * `--imp-radius-lg` is 8px, which on a 44px tile reads as a barely-softened
 * square. 14px is the keycap proportion (roughly a third of the side) --
 * clearly round, still unmistakably a square rather than a pill.
 *
 * NO HAIRLINE HERE. The composer dropped its top border -- a line across the
 * bottom of the window made the field feel penned in -- so the rail's foot
 * must not draw one either, or the corner would show a stub of a rule that
 * stops in mid-air.
 */

interface Props {
  /** True while the launchpad is open -- the tile stays lit under it. */
  open: boolean;
  onToggle: () => void;
  /** Agency logo when branded, the Imperal mark otherwise. */
  logoSrc: string;
  logoAlt: string;
  /** "⌘K" / "Ctrl K", resolved for THIS machine by the caller. */
  hint: string;
}

export default function StartButton({ open, onToggle, logoSrc, logoAlt, hint }: Props) {
  return (
    <Tooltip
      text={`Start  ·  all apps  ·  ${hint}`}
      side="right"
      /* Fill the rail and bleed through its bottom padding, so the ZONE ends
         flush with the window edge exactly where the composer does. The
         negative margin uses the SAME token as the padding it cancels, so the
         two cannot drift apart if that token is ever retuned. */
      className="w-full mt-auto -mb-[var(--imp-sidebar-padding-y)]"
    >
      <div
        className="flex w-full items-center justify-center
          h-[var(--imp-composer-h,87px)] min-h-[56px]"
      >
        <button
          type="button"
          onClick={onToggle}
          aria-label="Start — open all apps"
          aria-haspopup="dialog"
          aria-expanded={open}
          data-testid="start-button"
          className={`group relative flex h-11 w-11 shrink-0 items-center justify-center
            overflow-hidden rounded-[14px]
            transition-all duration-200 ease-out
            focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2
            focus-visible:ring-[var(--imp-color-primary)]
            focus-visible:ring-offset-[var(--imp-color-surface-0)]
            hover:-translate-y-[1.5px] hover:shadow-lg active:translate-y-0 active:scale-[0.96]
            ${open ? 'brightness-110 shadow-lg ring-2 ring-[var(--imp-color-primary)]/50' : ''}`}
          style={{
            backgroundImage:
              'linear-gradient(135deg, color-mix(in srgb, var(--imp-color-primary) 88%, white) 0%, var(--imp-color-primary) 50%, color-mix(in srgb, var(--imp-color-primary) 80%, black) 100%)',
            boxShadow: open
              ? '0 0 20px color-mix(in srgb, var(--imp-color-primary) 50%, transparent), inset 0 1px 0 0 rgba(255,255,255,0.45)'
              : '0 4px 14px color-mix(in srgb, var(--imp-color-primary) 35%, transparent), inset 0 1px 0 0 rgba(255,255,255,0.3)',
            border: '1px solid rgba(255,255,255,0.18)',
          }}
        >
          {/* Ambient micro-glow effect */}
          <span
            aria-hidden
            className="pointer-events-none absolute -inset-1 opacity-0 blur-sm transition-opacity duration-300 group-hover:opacity-100"
            style={{
              background: 'radial-gradient(circle, color-mix(in srgb, var(--imp-color-primary) 60%, white) 0%, transparent 70%)',
            }}
          />
          {/* Gloss highlight */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-75 transition-opacity duration-200 group-hover:opacity-100"
            style={{
              background:
                'radial-gradient(120% 90% at 50% -20%, rgba(255,255,255,0.45), transparent 60%)',
            }}
          />
          <BrandLogo src={logoSrc} alt={logoAlt} interactive tone="on-primary" />
        </button>
      </div>
    </Tooltip>
  );
}
