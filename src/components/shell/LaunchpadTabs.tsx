'use client';

import { LayoutGrid, Store } from 'lucide-react';

/**
 * The launchpad's two worlds, as a real tab strip.
 *
 * WHY TABS AND NOT TWO STACKED SECTIONS: stacked, the marketplace was a
 * footnote under the user's own apps -- you had to scroll past everything you
 * own to reach anything you might want, and the store could never be more
 * than a handful of tiles without burying the launcher's primary job. As a
 * tab it gets the whole window: browse it, filter it by category, page
 * through it, without ever leaving the modal.
 *
 * THE COUNTS ARE PART OF THE CONTRACT. Each tab states its own size, so the
 * strip answers "is there anything over there?" before you click. That is
 * also the fix for the caption that used to read "1 in marketplace" when the
 * catalog held 28: the number shown here is the catalog's own total, not the
 * leftovers of one page after subtracting what you own.
 */

export type LaunchpadTab = 'installed' | 'store';

interface Props {
  active: LaunchpadTab;
  onChange: (tab: LaunchpadTab) => void;
  installedCount: number;
  storeCount: number;
  /** True while the store count is still being fetched -- the badge shows a
   *  placeholder rather than a confident, wrong zero. */
  storeLoading: boolean;
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="ml-1.5 rounded-full bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium leading-none text-muted tabular-nums">
      {children}
    </span>
  );
}

export default function LaunchpadTabs({
  active,
  onChange,
  installedCount,
  storeCount,
  storeLoading,
}: Props) {
  const tabs: {
    id: LaunchpadTab;
    label: string;
    icon: React.ReactNode;
    count: React.ReactNode;
  }[] = [
    {
      id: 'installed',
      label: 'My apps',
      icon: <LayoutGrid className="w-3.5 h-3.5" aria-hidden />,
      count: installedCount,
    },
    {
      id: 'store',
      label: 'Marketplace',
      icon: <Store className="w-3.5 h-3.5" aria-hidden />,
      count: storeLoading && storeCount === 0 ? '·' : storeCount,
    },
  ];

  return (
    <div
      role="tablist"
      aria-label="Launchpad sections"
      className="flex items-center gap-1 px-2 sm:px-3 border-b border-hair"
    >
      {tabs.map((t) => {
        const on = active === t.id;
        return (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={on}
            aria-controls={`lp-panel-${t.id}`}
            id={`lp-tab-${t.id}`}
            /* Only the ACTIVE tab is in the tab order. Arrow keys belong to
               the grid below, so a keyboard user tabs into the strip once and
               switches with the shortcut, instead of having to step through
               every tab to reach the content. */
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={`relative flex items-center gap-1.5 px-3 sm:px-4 py-2.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary rounded-t-lg ${
              on ? 'text-body' : 'text-subtle hover:text-muted'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
            <Badge>{t.count}</Badge>
            {/* The underline is drawn as its own element rather than a border
                so it can sit flush on the container's hairline and animate
                without shifting the label by a pixel. */}
            <span
              aria-hidden
              className={`absolute inset-x-2 -bottom-px h-0.5 rounded-full transition-all duration-200 ${
                on ? 'bg-primary opacity-100' : 'opacity-0'
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}
