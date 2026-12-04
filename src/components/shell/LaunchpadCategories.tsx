'use client';

import { useEffect, useRef } from 'react';
import type { MarketplaceCategory } from '@/lib/shell/use-marketplace-search';

/**
 * The category rail across the top of the marketplace tab.
 *
 * WHY IT MOVED UP: it used to sit at the foot of the window, and the argument
 * for that was screen budget -- search, tabs, then a third row would push the
 * tiles down. But it put the control AFTER its own effect: you scrolled a
 * grid, hit the bottom, and only there learned it could have been narrowed.
 * A filter belongs upstream of what it filters -- that is where every
 * storefront puts it, and where a screen reader meets it before the results.
 *
 * The height cost is paid back by the row staying a SINGLE scrolling line
 * (below) instead of wrapping, so the grid loses one row of chrome, not two.
 *
 * IT SCROLLS RATHER THAN WRAPS. Eight categories plus "All" will not fit on a
 * phone, and a wrapping row would silently eat two lines of grid on the
 * smallest screen. A single scrolling line keeps the window's height stable
 * no matter how large the catalog's taxonomy grows.
 *
 * The counts come from the marketplace itself, so a category that would show
 * an empty grid never gets a pill in the first place.
 */

interface Props {
  categories: MarketplaceCategory[];
  active: string;
  onChange: (category: string) => void;
  /** Size of the whole catalog, for the "All" pill. */
  total: number;
}

export default function LaunchpadCategories({
  categories,
  active,
  onChange,
  total,
}: Props) {
  const railRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLButtonElement>(null);

  // Keep the chosen pill in view. Picking a category off-screen (via keyboard,
  // or after the rail was scrolled) must not leave the user staring at a
  // filtered grid with no visible indication of WHICH filter is on.
  useEffect(() => {
    activeRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [active]);

  if (categories.length === 0) return null;

  const pill = (on: boolean) =>
    `shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
      on
        ? 'border-primary bg-primary text-on-primary'
        : 'border-hair bg-surface-2 text-muted hover:border-primary/50 hover:text-body'
    }`;

  return (
    <div
      ref={railRef}
      role="group"
      aria-label="Filter by category"
      /* `scrollbar-none` keeps the rail from reserving a scrollbar gutter that
         would clip the pills' rounded ends on desktop browsers that show one. */
      data-testid="category-rail"
      className="flex items-center gap-1.5 overflow-x-auto scrollbar-none px-4 sm:px-5 py-2.5 border-b border-hair"
    >
      <button
        type="button"
        ref={active === '' ? activeRef : undefined}
        onClick={() => onChange('')}
        aria-pressed={active === ''}
        className={pill(active === '')}
      >
        All
        <span className="opacity-60 tabular-nums">{total}</span>
      </button>

      {categories.map((c) => {
        const on = active === c.category;
        return (
          <button
            key={c.category}
            type="button"
            ref={on ? activeRef : undefined}
            onClick={() => onChange(on ? '' : c.category)}
            aria-pressed={on}
            title={c.description || c.name}
            className={pill(on)}
          >
            {c.icon && (
              <span aria-hidden className="text-[13px] leading-none">
                {c.icon}
              </span>
            )}
            <span className="whitespace-nowrap">{c.name}</span>
            <span className="opacity-60 tabular-nums">{c.count}</span>
          </button>
        );
      })}
    </div>
  );
}
