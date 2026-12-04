'use client';

import Tooltip from '@/components/chat/Tooltip';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, Search, Store, X } from 'lucide-react';
import { InstalledTile, StoreTile } from '@/components/shell/LaunchpadTile';
import LaunchpadTabs, { type LaunchpadTab } from '@/components/shell/LaunchpadTabs';
import LaunchpadCategories from '@/components/shell/LaunchpadCategories';
import { MAX_PINNED, type PinnableApp } from '@/lib/pinned-apps';
import { buildSections, flattenSections } from '@/lib/shell/launchpad-sections';
import { searchDocs } from '@/lib/shell/store-search';
import {
  useMarketplaceSearch,
  useMarketplaceCategories,
  useInstallApp,
  storeAppToDoc,
  type StoreApp,
} from '@/lib/shell/use-marketplace-search';
import { useDeveloperStatuses } from '@/lib/shell/use-developer-statuses';

interface Props {
  open: boolean;
  onClose: () => void;
  apps: PinnableApp[];
  pinned: string[];
  onTogglePin: (appId: string) => void;
}

/**
 * How many store matches the INSTALLED tab shows inline before it stops and
 * offers the store tab instead.
 *
 * One full row at the widest breakpoint. The inline block is an answer to
 * "you searched your apps and have none of these" -- it must be a glance, not
 * a second storefront pushed under the first. Past a row, the store tab is
 * the better place and the button says so.
 */
const CROSS_TAB_MAX = 6;

/**
 * The launchpad: two tabs in one window -- what you have, and the whole store.
 *
 * WHY TABS REPLACED STACKED SECTIONS
 * ----------------------------------
 * Stacked, the marketplace was a footnote: you scrolled past everything you
 * own to reach it, so it could never show more than a few tiles without
 * burying the launcher's real job. Worse, it was fed by a 12-card request
 * with the user's own apps subtracted afterwards -- on an account with 16
 * installed that left exactly ONE survivor, under a caption reading
 * "1 in marketplace" while the catalog held 28. The number was arithmetic on
 * a page fragment, presented as the size of a store.
 *
 * As a tab, the marketplace gets the entire window: browse the catalog, filter
 * it by category along the foot, install without leaving the modal. And the
 * counts finally describe live state -- the tab badge shows the catalog's own
 * total, not the remains of one page.
 *
 * SEARCH STILL SPANS BOTH. The box filters the active tab, but a search on
 * "My apps" that matches nothing you own while matching things in the store
 * says so, with a control that takes you there. A launcher that answers
 * "nothing" when the answer is "not yours, but it exists" is lying by
 * omission -- which is the whole reason the store was brought in here.
 */
export default function AppLaunchpad({ open, onClose, apps, pinned, onTogglePin }: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<LaunchpadTab>('installed');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [cursor, setCursor] = useState(0);
  const [justInstalled, setJustInstalled] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const installedIds = useMemo(
    () => new Set(apps.map((a) => a.extension_id)),
    [apps],
  );
  const pinnedSet = useMemo(() => new Set(pinned), [pinned]);

  // The store is fetched whenever the launchpad is open, not only while its
  // tab is showing. Two reasons, both load-bearing now:
  //   - the tab badge has to state a real number before anyone clicks it;
  //   - the INSTALLED tab borrows the catalog to search your own apps by
  //     description and tags (see `sections` above), so the join data must be
  //     in hand on the tab where the store is not even visible.
  //
  // The category filter is deliberately NOT applied while searching from the
  // installed tab -- a hidden filter narrowing a cross-tab hint would make
  // the hint's count disagree with what the store tab then shows.
  const {
    results: storeApps,
    catalog: storeCatalog,
    loading: storeLoading,
    total: storeTotal,
    availableCount: storeAvailable,
    matchesEverywhere: storeMatchesEverywhere,
    resultsEverywhere: storeEverywhere,
    truncated: storeTruncated,
  } = useMarketplaceSearch(query, {
    enabled: open,
    installedIds,
    category: tab === 'store' ? category : '',
  });

  const categories = useMarketplaceCategories(open);

  /**
   * Publication status for the user's OWN apps, so an installed tile can say
   * "Unpublished" instead of leaving its meta row blank. Keyed by app_id;
   * empty for everyone without a developer profile, which is most people.
   */
  const devStatuses = useDeveloperStatuses(open);
  const { install, uninstall, busyId } = useInstallApp();

  /**
   * The human name of the selected category ("Developer Tools"), not its id
   * ("developer-tools"). Empty string when nothing is selected.
   *
   * Sentences shown to a person must use the words the person clicked. The
   * pill says "Developer Tools", so the empty state has to say the same --
   * echoing the raw id back is how a UI ends up talking about itself instead
   * of to you.
   */
  const activeCategoryName = useMemo(
    () => categories.find((c) => c.category === category)?.name || category,
    [categories, category],
  );

  /**
   * "My apps", divided the way a Start menu divides things, and searched by
   * the SAME engine the store uses.
   *
   * WHY THE CATALOG IS BORROWED HERE
   * --------------------------------
   * An installed app, as the shell knows it, is three fields: id, name and a
   * `system` flag. Ranked on that alone, searching your own apps could only
   * ever be substring-on-name again -- the exact shallowness just removed
   * from the store.
   *
   * But the marketplace's record for the SAME app carries its description,
   * tags, category and tool names. Joining the two by id is why typing
   * "kanban" finds the Vikunja you ALREADY have, not just the one you could
   * buy. That join is the difference between one search box and two that
   * merely share a text field.
   *
   * It reads `storeCatalog` (as fetched) and never `storeApps` (ranked): the
   * ranked list shrinks to matches as you type, so a lookup table built from
   * it would empty out exactly when the search needs it most.
   *
   * When the catalog has not arrived -- offline, first render, or an app that
   * is not in the store at all -- the document falls back to id + name and
   * still matches. Degraded, never broken.
   */
  const catalogById = useMemo(() => {
    const m = new Map<string, StoreApp>();
    for (const a of storeCatalog) m.set(a.app_id, a);
    return m;
  }, [storeCatalog]);

  const sections = useMemo(() => {
    const docs = apps.map((app) => {
      const cat = catalogById.get(app.extension_id);
      // The shell's own id/name win over the catalog's: a renamed or
      // agency-branded app must be findable by what the user actually sees.
      const doc = cat
        ? { ...storeAppToDoc(cat, true), id: app.extension_id, name: app.display_name }
        : { id: app.extension_id, name: app.display_name, category: app.category };
      return {
        ...doc,
        // THE DIVIDERS COME FROM THE CATALOG NOW.
        //
        // An installed record carries a category for only a handful of apps
        // (measured: 4 of 30), so grouping on it produced one small honest
        // group and a 20-tile bucket called "Your apps" -- headings that
        // described the DATA's gaps rather than the user's collection. The
        // marketplace knows every app's canonical category, and it is already
        // joined here by id for search. Same join, better dividers.
        app: {
          ...app,
          category: cat?.category_id || cat?.category || app.category,
          category_label: cat?.category_name,
        },
      };
    });
    return buildSections(
      searchDocs(docs, query).map((r) => r.doc.app),
      { searching: query.trim().length > 0 },
    );
  }, [apps, query, catalogById]);

  /**
   * The SAME apps, flattened in the order they are drawn.
   *
   * This must stay derived from `sections` rather than recomputed: the
   * keyboard cursor is an index into this list, so if the two ever disagreed
   * the arrow keys would highlight a different tile than the one they move
   * to -- the classic grouped-list bug.
   */
  const installedApps = useMemo(() => flattenSections(sections), [sections]);

  // The list the keyboard walks: whichever tab is showing. One cursor over one
  // visible list -- the previous version walked both sections at once, which
  // only worked because both were on screen at the same time.
  const active = tab === 'installed' ? installedApps : storeApps;

  // Reset per-opening state. Without this the launchpad reopens still
  // filtered by whatever was typed last time, on whatever tab was last used.
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setCategory('');
    setTab('installed');
    setCursor(0);
    setJustInstalled(new Set());
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  // Focus discipline: whoever had focus before gets it back on close.
  // Without this a keyboard user is dumped at the top of the document.
  useEffect(() => {
    if (open) return;
    restoreFocusRef.current?.focus?.();
    restoreFocusRef.current = null;
  }, [open]);

  // Switching tab or category swaps the entire list under the cursor. Leaving
  // it where it was would highlight an unrelated tile -- or point past the end
  // of a shorter list.
  useEffect(() => {
    setCursor(0);
  }, [tab, category]);

  // A filtered list can also be shorter than the cursor that was valid a
  // keystroke ago.
  useEffect(() => {
    if (cursor >= active.length) setCursor(Math.max(0, active.length - 1));
  }, [active.length, cursor]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const launch = useCallback(
    (extensionId: string) => {
      onClose();
      router.push(extensionId === 'marketplace' ? '/marketplace' : `/ext/${extensionId}`);
    },
    [onClose, router],
  );

  const openDetail = useCallback(
    (appId: string) => {
      onClose();
      router.push(`/marketplace/${appId}`);
    },
    [onClose, router],
  );

  const handleInstall = useCallback(
    async (app: StoreApp) => {
      const ok = await install(app.app_id);
      if (!ok) {
        // The gateway refused (auth, policy, payment). The storefront states
        // the reason properly; a launcher tile has nowhere to put it.
        openDetail(app.app_id);
        return;
      }
      setJustInstalled((s) => new Set(s).add(app.app_id));
    },
    [install, openDetail],
  );

  /**
   * Remove an app from the store tab.
   *
   * The tile arms the confirmation (two taps, see LaunchpadTile); by the time
   * this runs the decision is made. On success `justInstalled` is cleared for
   * that id -- otherwise a tile installed and then removed in the same
   * session would keep claiming ownership from stale local state, while the
   * shell's own extension list says otherwise.
   *
   * The gateway publishes an `extension` SSE event on uninstall, so the rail,
   * the launchpad and the tray converge on their own. Nothing is faked here.
   */
  const handleUninstall = useCallback(
    async (app: StoreApp) => {
      const ok = await uninstall(app.app_id);
      if (!ok) {
        // Refused (policy, a dependency, an in-flight subscription). The
        // storefront states the reason; a launcher tile has nowhere to put it.
        openDetail(app.app_id);
        return;
      }
      setJustInstalled((s) => {
        if (!s.has(app.app_id)) return s;
        const next = new Set(s);
        next.delete(app.app_id);
        return next;
      });
    },
    [uninstall, openDetail],
  );

  /**
   * Remove an app from the INSTALLED tab.
   *
   * Deliberately the same call as the store tab's uninstall rather than a
   * second path: one gesture, one request, one set of failure semantics. A
   * "my apps" list that removed things differently from the store is how the
   * two views end up disagreeing about what you own.
   *
   * The tile arms the confirmation, so by the time this runs the decision is
   * made. On refusal the storefront explains why -- a tile has nowhere to put
   * a reason.
   */
  const handleRemoveInstalled = useCallback(
    async (extensionId: string) => {
      const ok = await uninstall(extensionId);
      if (!ok) openDetail(extensionId);
    },
    [uninstall, openDetail],
  );

  /**
   * Arrow keys move by grid geometry, not list index: down means "one row
   * down" = +columns, and the column count changes with the breakpoint.
   * Reading it back from the laid-out DOM keeps the keyboard in agreement
   * with what is actually on screen.
   */
  const columns = useCallback(() => {
    const grid = gridRef.current;
    if (!grid) return 1;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length;
    return Math.max(1, cols);
  }, []);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }

      // Tab walks between the two worlds. It is the one chord every tabbed
      // interface already trains people to expect, and it keeps the whole
      // marketplace reachable without the mouse ever leaving the search box.
      if (e.key === 'Tab') {
        e.preventDefault();
        setTab((t) => (t === 'installed' ? 'store' : 'installed'));
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const hit = active[cursor] as PinnableApp & StoreApp | undefined;
        if (!hit) return;
        // Enter opens what you own and inspects what you do not: installing on
        // a keystroke would spend money without a decision.
        if (tab === 'installed') launch((hit as PinnableApp).extension_id);
        else openDetail((hit as StoreApp).app_id);
        return;
      }

      const step =
        e.key === 'ArrowRight' ? 1
        : e.key === 'ArrowLeft' ? -1
        : e.key === 'ArrowDown' ? columns()
        : e.key === 'ArrowUp' ? -columns()
        : 0;

      if (step === 0) return;
      e.preventDefault();
      setCursor((c) => {
        const next = c + step;
        // Clamp rather than wrap: wrapping from the last tile to the first is
        // disorienting in a grid several rows tall.
        if (next < 0 || next >= active.length) return c;
        return next;
      });
    },
    [active, columns, cursor, launch, openDetail, onClose, tab],
  );

  if (!mounted || !open) return null;

  const atCap = pinned.length >= MAX_PINNED;
  const q = query.trim();

  // The cross-tab hint: you searched here, the answer is over there.
  const crossTabHint =
    tab === 'installed' && q.length > 0 && installedApps.length === 0 && storeApps.length > 0;

  /**
   * THE GRID FITS ITSELF. It used to be `grid-cols-3 sm:4 md:5 lg:6` -- column
   * counts chosen against VIEWPORT breakpoints, while the thing being laid out
   * is a fixed-width dialog inside that viewport. The two only agree by
   * coincidence: the window is `min(94vw, 52rem)`, so between roughly 640px
   * and 832px of viewport the dialog stops growing while the breakpoints keep
   * firing, and tiles stretch wider and wider apart until the next one lands.
   *
   * `auto-fill` + `minmax` asks the browser the right question instead: fit as
   * many 6.5rem tiles as this row can hold. Columns then follow the CONTAINER,
   * every tile is the same width, and the spacing never depends on which
   * breakpoint the outer window happens to be in.
   */
  const GRID =
    'grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(6.5rem,1fr))]';

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center"
      role="dialog"
      aria-modal="true"
      aria-label="All apps"
      onKeyDown={onKeyDown}
    >
      {/* Backdrop. Clicking it closes -- the same affordance every OS launcher
          has, and the reason the panel below stops propagation. */}
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-md animate-in fade-in duration-150"
        onClick={onClose}
        aria-hidden
      />

      <div
        className="relative mt-[6vh] sm:mt-[8vh] w-[min(94vw,52rem)] h-[min(78vh,42rem)] flex flex-col rounded-2xl border border-white/[0.08] bg-zinc-950/85 backdrop-blur-2xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.06),inset_0_1px_0_0_rgba(255,255,255,0.12)] animate-in fade-in zoom-in-95 duration-150 overflow-hidden text-zinc-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* SEARCH. One field for both tabs -- it filters whichever one is
            showing, so it sits above them rather than inside either.

            IT LOOKS LIKE A FIELD NOW. It used to be a bare icon and a
            transparent input on the window's own background: functionally a
            search box, visually a caption. People did not notice they could
            type. Giving it a filled inset well, a border and a focus ring
            costs one row of chrome and removes the guesswork -- this is the
            single most-used control in the launcher. */}
        <div className="px-4 pb-3 pt-3.5 sm:px-5">
          <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3.5 py-2.5 transition-all duration-200 focus-within:border-primary/50 focus-within:bg-white/[0.05] focus-within:ring-1 focus-within:ring-primary/30 focus-within:shadow-[0_0_20px_rgba(59,130,246,0.15)]">
            <Search className="w-4 h-4 text-subtle shrink-0" aria-hidden />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
              placeholder={
                tab === 'installed'
                  ? 'Search apps, commands or settings...'
                  : 'Search the marketplace...'
              }
              aria-label="Search apps, commands, or settings"
              className="flex-1 min-w-0 bg-transparent text-sm text-body placeholder:text-subtle focus:outline-none"
            />
            {storeLoading && (
              <Loader2 className="w-3.5 h-3.5 text-subtle animate-spin shrink-0" aria-hidden />
            )}
            {query.length > 0 && (
              <Tooltip text="Clear search">
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCursor(0);
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-surface-3 text-subtle transition-colors hover:bg-danger/15 hover:text-danger"
              >
                <X className="h-3 w-3" />
              </button>
              </Tooltip>
            )}
            <kbd className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono text-subtle border border-hair/80 bg-surface-3/50 rounded px-1.5 py-0.5">
              <span>esc</span>
            </kbd>
            <button
              onClick={onClose}
              aria-label="Close"
              className="sm:hidden p-1 text-muted hover:text-body shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <LaunchpadTabs
          active={tab}
          onChange={setTab}
          installedCount={installedApps.length}
          storeCount={storeTotal}
          storeLoading={storeLoading}
        />

        {/* Categories: only on the store tab, and directly UNDER the tab strip
            -- above the grid they filter, not below it.

            They used to sit at the foot of the window. That put the control
            after its effect in reading order: you scrolled a grid, reached the
            bottom, and only there discovered it could have been narrowed. A
            filter belongs upstream of the thing it filters, which is also
            where every storefront and file manager puts it, and where a
            screen reader announces it before the results. */}
        {tab === 'store' && (
          <LaunchpadCategories
            categories={categories}
            active={category}
            onChange={setCategory}
            total={storeTotal}
          />
        )}

        {/* The one scrolling region. The window keeps a FIXED height so that
            switching tabs does not resize the modal under the pointer -- a
            dialog that jumps as you click between its own tabs feels broken
            even when every tab is correct. */}
        <div
          className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5"
          role="tabpanel"
          id={`lp-panel-${tab}`}
          aria-labelledby={`lp-tab-${tab}`}
        >
          {tab === 'installed' ? (
            installedApps.length > 0 ? (
              /* Sections, not one flat grid: the platform's own apps now live
                 in here too, and a Start menu that lists thirty tiles with no
                 divisions is a drawer, not a menu.

                 The cursor index runs CONTINUOUSLY across the sections --
                 `flatIndex` below -- because the keyboard walks one list while
                 the eye reads several. `gridRef` goes on the first grid only;
                 it exists so the arrow keys can read the real column count out
                 of the laid-out DOM, and every section shares one template. */
              <div className="space-y-5">
                {sections.map((section, si) => {
                  const offset = sections
                    .slice(0, si)
                    .reduce((n, s) => n + s.apps.length, 0);
                  return (
                    <section key={section.id} aria-label={section.title}>
                      <div className="sticky top-0 z-[1] -mx-1 mb-2 flex items-center gap-2 bg-surface-1/95 px-1 py-1 backdrop-blur-sm">
                        <h3 className="text-[10px] font-semibold uppercase tracking-wider text-subtle">
                          {section.title}
                        </h3>
                        <span className="text-[10px] tabular-nums text-subtle/70">
                          {section.apps.length}
                        </span>
                        <div className="h-px flex-1 bg-[var(--imp-color-border-subtle)]" aria-hidden />
                      </div>
                      <div ref={si === 0 ? gridRef : undefined} className={GRID}>
                        {section.apps.map((app, i) => {
                          const flatIndex = offset + i;
                          return (
                            <InstalledTile
                              key={app.extension_id}
                              appId={app.extension_id}
                              displayName={app.display_name}
                              active={flatIndex === cursor}
                              isPinned={pinnedSet.has(app.extension_id)}
                              atCap={atCap}
                              isSystem={app.system}
                              devStatus={devStatuses[app.extension_id]}
                              busy={busyId === app.extension_id}
                              onOpen={() => launch(app.extension_id)}
                              onHover={() => setCursor(flatIndex)}
                              onTogglePin={() => onTogglePin(app.extension_id)}
                              onRemove={() => handleRemoveInstalled(app.extension_id)}
                            />
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              <p className="text-center text-sm text-subtle py-12">
                {q ? `None of your apps match "${q}"` : 'No apps yet'}
              </p>
            )
          ) : storeApps.length > 0 ? (
            <div ref={gridRef} className={GRID}>
              {storeApps.map((app, i) => (
                <StoreTile
                  key={app.app_id}
                  app={app}
                  active={i === cursor}
                  busy={busyId === app.app_id}
                  justInstalled={justInstalled.has(app.app_id)}
                  installed={installedIds.has(app.app_id) || Boolean(app.is_installed)}
                  onHover={() => setCursor(i)}
                  onInstall={() => handleInstall(app)}
                  onUninstall={() => handleUninstall(app)}
                  onOpenDetail={() => openDetail(app.app_id)}
                />
              ))}
            </div>
          ) : storeLoading ? (
            <p className="text-center text-sm text-subtle py-12">Loading the marketplace...</p>
          ) : (
            /* EMPTY IS NEVER A DEAD END.
               The store lists the WHOLE catalog now, owned apps included, so
               "you already have everything" is not a state that can exist.
               What CAN happen is a query that matches nothing HERE while
               matching plenty one pill over -- and answering that with a flat
               "no results" is the exact lie that made searching inside a
               category feel broken. So when the category is what hid the
               answer, we say so and offer the way out in the same breath. */
            q && category && storeEverywhere.length > 0 ? (
              /* THE ANSWER, NOT A BUTTON THAT PROMISES ONE.
                 This used to be "Search all categories (2)": a count, and a
                 click to find out what the two actually were. The apps were
                 already ranked and in hand, so the click bought nothing --
                 it just made the user pay for information we were sitting on.
                 Show the apps. The category pill stays selected, so nothing
                 has been done behind the user's back; these are plainly
                 labelled as coming from elsewhere. */
              <section aria-label="Found in other categories">
                <div className="mb-3 flex items-center gap-2.5">
                  <Search className="h-3.5 w-3.5 shrink-0 text-subtle" aria-hidden />
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-subtle">
                    Found in other categories
                  </h3>
                  <span className="text-[10px] tabular-nums text-subtle/70">
                    {storeEverywhere.length}
                  </span>
                  <div className="h-px flex-1 bg-[var(--imp-color-border-subtle)]" aria-hidden />
                </div>

                <div className={GRID}>
                  {storeEverywhere.map((app) => (
                    <StoreTile
                      key={app.app_id}
                      app={app}
                      active={false}
                      busy={busyId === app.app_id}
                      justInstalled={justInstalled.has(app.app_id)}
                      installed={installedIds.has(app.app_id) || Boolean(app.is_installed)}
                      onHover={() => undefined}
                      onInstall={() => handleInstall(app)}
                      onUninstall={() => handleUninstall(app)}
                      onOpenDetail={() => openDetail(app.app_id)}
                    />
                  ))}
                </div>

                <p className="mt-3 text-center text-[11px] text-subtle">
                  Nothing in <span className="text-body">{activeCategoryName}</span> matches
                  {' '}&ldquo;{q}&rdquo;
                </p>
              </section>
            ) : (
              <div className="flex flex-col items-center gap-3 py-12 text-center">
                <p className="text-sm text-subtle">
                  {q
                    ? `Nothing in the marketplace matches "${q}"`
                    : category
                      ? 'No apps in this category yet'
                      : 'The marketplace is unavailable right now'}
                </p>
              </div>
            )
          )}

          {/* FOUND IN THE MARKETPLACE -- the apps themselves, not a number.
              This used to be a single button reading "1 match in the
              marketplace", which asks you to take its word for it and click
              through to find out WHAT matched. If the answer is one app, the
              honest way to say so is to show that app. So the results appear
              right here, below a divider, as the same tiles the store tab
              draws -- installable on the spot, with the store tab one click
              away for the full listing. */}
          {crossTabHint && (
            <section aria-label="Found in the marketplace" className="mt-6">
              <div className="mb-3 flex items-center gap-2.5">
                <Store className="h-3.5 w-3.5 shrink-0 text-subtle" aria-hidden />
                <h3 className="text-[10px] font-semibold uppercase tracking-wider text-subtle">
                  In the marketplace
                </h3>
                <span className="text-[10px] tabular-nums text-subtle/70">
                  {storeApps.length}
                </span>
                <div className="h-px flex-1 bg-[var(--imp-color-border-subtle)]" aria-hidden />
              </div>

              <div className={GRID}>
                {storeApps.slice(0, CROSS_TAB_MAX).map((app) => (
                  <StoreTile
                    key={app.app_id}
                    app={app}
                    active={false}
                    busy={busyId === app.app_id}
                    justInstalled={justInstalled.has(app.app_id)}
                    installed={installedIds.has(app.app_id) || Boolean(app.is_installed)}
                    onHover={() => {}}
                    onInstall={() => handleInstall(app)}
                    onUninstall={() => handleUninstall(app)}
                    onOpenDetail={() => openDetail(app.app_id)}
                  />
                ))}
              </div>

              {storeApps.length > CROSS_TAB_MAX && (
                <button
                  type="button"
                  onClick={() => setTab('store')}
                  className="mx-auto mt-3 flex items-center gap-2 rounded-lg border border-hair bg-surface-2 px-3.5 py-2 text-xs text-muted transition-colors hover:border-primary/50 hover:text-body"
                >
                  See all {storeApps.length} in the marketplace
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden />
                </button>
              )}
            </section>
          )}
        </div>

        <div className="px-4 sm:px-5 py-2.5 border-t border-hair flex items-center justify-between gap-3 text-[11px] text-subtle">
          <span className="truncate">
            {tab === 'installed' ? (
              <>{installedApps.length} of your apps</>
            ) : (
              <>
                {/* Three different numbers, and they must not be confused:
                      storeApps.length -- what is ON SCREEN right now (the
                        catalog after the query and category filter),
                      storeAvailable   -- of those, the ones not already owned,
                      storeTotal       -- the size of the catalog itself.
                    The store lists owned apps now, so "N available" can no
                    longer be the length of the grid: that number would count
                    apps the user already has and invite them to get them
                    again. */}
                {q || category
                  ? `${storeApps.length} ${storeApps.length === 1 ? 'result' : 'results'}`
                  : `${storeTotal} apps`}
                {storeAvailable > 0 && ` · ${storeAvailable} to install`}
                {storeTruncated && ' (showing the first page)'}
              </>
            )}
          </span>
          <span className="hidden sm:inline shrink-0">
            {pinned.length}/{MAX_PINNED} pinned · ⇥ switch · ↑↓←→ navigate · ⏎ open
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
