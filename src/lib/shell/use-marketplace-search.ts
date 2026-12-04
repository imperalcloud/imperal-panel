'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { searchDocs, type SearchDoc } from './store-search';

/**
 * The marketplace half of the launchpad: the catalog, ranked locally.
 *
 * WHY THE CATALOG IS FETCHED WHOLE AND SEARCHED HERE
 * --------------------------------------------------
 * This hook used to forward every keystroke to the gateway as `search=` and
 * render whatever came back. That made the gateway's matcher the panel's
 * search engine, and from here it is a black box we do not own: it matched
 * names, so "todo list", "kanban", "task tracker" and "vikuna" all returned
 * nothing while Vikunja's own description contained those words.
 *
 * Now the tab asks ONCE for the catalog and ranks it in the browser with
 * @/lib/shell/store-search -- the same engine the installed tab uses. Three
 * things follow, and all three are the point:
 *
 *   1. ONE NOTION OF RELEVANT. Your apps and the store are scored by the same
 *      function over the same document shape. A single search box can then
 *      honestly answer for both, instead of splicing two rankings together.
 *   2. NO NETWORK IN THE KEYSTROKE PATH. Ranking 28 documents takes
 *      microseconds; results land on the render you typed. Debounce exists
 *      only for the refetch, not for search.
 *   3. TYPO TOLERANCE AND SYNONYMS WITHOUT TOUCHING THE GATEWAY. The store
 *      engine is ours; the gateway is not ours to change.
 *
 * THE PAGE-SIZE CEILING IS REAL, AND THE CATALOG ALREADY EXCEEDS IT
 * -----------------------------------------------------------------
 * Measured against the live gateway on 2026-08-23:
 *
 *     per_page=50  -> 50 apps, total 77, pages 2
 *     per_page=78  -> (empty)
 *     per_page=100 -> (empty)
 *     per_page=200 -> (empty)
 *
 * Two things follow. First, the ceiling cannot be raised: above 50 the body
 * comes back EMPTY, which at the UI layer is indistinguishable from "the
 * catalog is empty" -- asking for 100 ships a store that silently shows
 * nothing. Second, one page is no longer the catalog. An earlier note in this
 * file said 28 apps and one page covered everything; that was true when it
 * was written and quietly stopped being true, leaving 27 apps that could not
 * be browsed, searched or installed from the launcher.
 *
 * So the fetch below PAGES: page 1 paints immediately, the rest merge in.
 * Local ranking makes completeness non-negotiable -- the engine can only rank
 * the documents it was handed, so a missing page is a permanently missing
 * answer, not just a shorter list.
 */

export interface StoreApp {
  app_id: string;
  display_name: string;
  short_description?: string;
  description?: string;
  category?: string;
  category_id?: string;
  category_name?: string;
  category_icon?: string;
  tags?: string[];
  tools?: Array<{ name: string; description?: string }> | string[];
  developer_name?: string;
  pricing_model: string;
  pricing_config?: Record<string, unknown> | null;
  price_range?: [number, number] | null;
  install_count?: number;
  avg_rating?: number;
  featured?: boolean;
  is_installed?: boolean;
}

export interface MarketplaceCategory {
  /** Gateway's canonical id -- what the `category` query param expects. */
  category: string;
  name: string;
  count: number;
  icon?: string;
  description?: string;
  group?: string;
  group_name?: string;
}

/** Measured ceiling, not a guess. See the note above. */
const PAGE_MAX = 50;

/**
 * How many pages the launcher will pull before it stops.
 *
 * 8 x 50 = 400 apps, which is roughly five times today's catalog. It exists
 * so a gateway bug (`pages: 9999`) cannot turn opening the Start menu into a
 * thousand requests. When the catalog genuinely passes this size the answer
 * is a server-side search endpoint, not a bigger number here -- and `total`
 * still reports the authority, so the footer will say so out loud.
 */
const MAX_PAGES = 8;

interface Options {
  /** Only reach for the network while the launchpad is actually open. */
  enabled: boolean;
  /** Apps the user owns. NOT subtracted -- see `installed` below. */
  installedIds: Set<string>;
  /** Canonical category id, or '' for everything. */
  category?: string;
}

interface StoreState {
  /** The whole catalog, ranked, WITH the user's own apps still in it. */
  results: StoreApp[];
  /**
   * The catalog as fetched: UNRANKED and UNFILTERED by the query.
   *
   * The installed tab joins against this by app_id to borrow descriptions,
   * tags and tool names for apps the shell only knows as id + name. It must
   * NOT read `results` for that: results shrink to the matches as you type,
   * so the lookup table would empty out exactly when the search needs it.
   */
  catalog: StoreApp[];
  loading: boolean;
  /** Size of the catalog the gateway reports. */
  total: number;
  /** How many of the ranked results the user does not already own. */
  availableCount: number;
  /**
   * Matches for the query across the WHOLE store, ignoring the category.
   *
   * Equals `results.length` when no category is selected. When one is, the
   * difference between the two is exactly the sentence the UI needs: "nothing
   * in this category -- N elsewhere".
   */
  matchesEverywhere: number;
  /**
   * The actual apps behind `matchesEverywhere`, ranked, category ignored.
   *
   * The count alone could only ever produce a button -- "Search all
   * categories (2)" -- which makes the user click to find out WHAT matched.
   * `ranked` is already computed for `results`, so handing it over costs
   * nothing and lets the UI show the apps themselves.
   */
  resultsEverywhere: StoreApp[];
  /** True when the catalog is bigger than one page. */
  truncated: boolean;
}

/** Tool lists arrive as objects from the gateway and as strings from tests. */
function toolNames(tools: StoreApp['tools']): string[] {
  if (!Array.isArray(tools)) return [];
  return tools
    .map((t) => (typeof t === 'string' ? t : t?.name))
    .filter((n): n is string => Boolean(n));
}

/** Project a catalog app onto the engine's document shape. One place, so a
 *  new searchable field is added once rather than in every caller. */
export function storeAppToDoc(app: StoreApp, installed: boolean): SearchDoc & { app: StoreApp } {
  return {
    app,
    id: app.app_id,
    name: app.display_name,
    keywords: Array.isArray(app.tags) ? app.tags : [],
    category: app.category_name || app.category,
    summary: app.short_description,
    description: app.description,
    tools: toolNames(app.tools),
    developer: app.developer_name,
    installs: app.install_count,
    rating: app.avg_rating,
    featured: app.featured,
    installed,
  };
}

/**
 * Browse and search the marketplace.
 *
 * TWO RULES, both earned the hard way:
 *
 * 1. CANCEL THE PREVIOUS FETCH -- responses race. A category switch can be
 *    answered after the next one and overwrite good results with stale ones.
 *    That bug never reproduces on a fast connection, so it must be prevented
 *    by construction, never tested for.
 *
 * 2. FAILURE IS SILENT -- if the store is unreachable the launcher must still
 *    launch. The user's own apps are unaffected; this half shows nothing.
 */
/**
 * The catalog, remembered ACROSS openings of the launchpad.
 *
 * WHY MODULE SCOPE AND NOT `useState`. Closing the launchpad unmounts the
 * hook, so anything held in component state dies with it. Every reopen then
 * paid for the whole catalog again -- page 1 plus the remaining pages, three
 * requests to show a list of apps that changes maybe once a week. The user
 * saw it as the launcher "assembling itself" on every single open, spinner
 * included.
 *
 * A module-level cache outlives the unmount, so the second open paints from
 * memory on the first render. The TTL is what keeps that honest: a freshly
 * published app appears without a reload, and a stale catalog cannot outlive
 * a coffee break.
 *
 * Invalidated eagerly on install/uninstall (see `useInstallApp`), because
 * those change install counts -- the field the store sorts by.
 */
const CATALOG_TTL_MS = 5 * 60_000;

let catalogCache: {
  apps: StoreApp[];
  total: number;
  pages: number;
  at: number;
} | null = null;

/** Drop the cached catalog so the next open refetches it. */
export function invalidateMarketplaceCatalog(): void {
  catalogCache = null;
}

export function useMarketplaceSearch(query: string, opts: Options): StoreState {
  const { enabled, installedIds, category = '' } = opts;
  const [apps, setApps] = useState<StoreApp[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(0);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  // The fetch depends on the CATEGORY only -- never on the query. Typing must
  // not hit the network: that is the whole reason ranking moved in-process.
  useEffect(() => {
    if (!enabled) return;

    // A warm catalog paints on the first render: no request, no spinner, no
    // empty grid. `seq` still advances so a slow response from a PREVIOUS
    // open cannot land afterwards and overwrite what is already on screen.
    if (catalogCache && Date.now() - catalogCache.at < CATALOG_TTL_MS) {
      ++seq.current;
      setApps(catalogCache.apps);
      setTotal(catalogCache.total);
      setPages(catalogCache.pages);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const mine = ++seq.current;
    setLoading(true);

    /**
     * THE CATEGORY IS NOT SENT. It is applied in memory, below.
     *
     * It used to be a query parameter, and that is precisely what made
     * "pick a category, then search" return nothing: the request came back
     * holding only that category's handful of apps, and the ranking engine
     * can only rank what it was handed. The search box looked broken while
     * behaving exactly as built -- it WAS searching, over 4 apps instead of
     * 77.
     *
     * Fetching the catalog once and filtering locally makes one search serve
     * everything, makes switching categories instant (no request, no
     * spinner), and lets the UI honestly report "nothing here, but 6
     * elsewhere" instead of a dead end.
     */
    const url = (page: number) =>
      `/api/marketplace/apps?${new URLSearchParams({
        per_page: String(PAGE_MAX),
        sort: 'installs',
        page: String(page),
      })}`;

    const get = (page: number) =>
      fetch(url(page), { signal: controller.signal }).then((r) => (r.ok ? r.json() : null));

    /**
     * Fetch the WHOLE catalog, page by page.
     *
     * Measured against the live gateway: total 77, per_page=50 -> 50 apps and
     * `pages: 2`, while per_page=78/100/200 all return an EMPTY body. So the
     * ceiling cannot be raised to swallow the catalog in one request -- asking
     * for more than 50 does not return more, it returns nothing.
     *
     * One page was what the code did before, and it was silently wrong the
     * moment the catalog outgrew 50: 27 apps existed and could not be found,
     * shown or installed from here. A store that cannot show its own stock is
     * not a store, and local ranking makes it worse -- the engine can only
     * rank what it was handed.
     *
     * Page 1 is rendered as soon as it lands and the rest are merged in when
     * they arrive: the grid paints at first-page speed instead of waiting for
     * the slowest request, and a failed later page degrades to fewer apps
     * rather than an empty store.
     */
    get(1)
      .then((first) => {
        if (mine !== seq.current) return;
        const list: StoreApp[] = Array.isArray(first?.apps) ? first.apps : [];
        const totalCount = typeof first?.total === 'number' ? first.total : list.length;
        const pageCount = typeof first?.pages === 'number' ? first.pages : 1;

        setApps(list);
        setTotal(totalCount);
        setPages(pageCount);

        if (pageCount <= 1) {
          // Whole catalog in one page: it is complete, so cache it here.
          catalogCache = { apps: list, total: totalCount, pages: pageCount, at: Date.now() };
          setLoading(false);
          return;
        }

        const rest = [];
        for (let p = 2; p <= Math.min(pageCount, MAX_PAGES); p++) rest.push(get(p));

        return Promise.all(rest).then((pages) => {
          if (mine !== seq.current) return;
          // De-duplicate by id: paging a list the gateway is also re-sorting
          // can repeat an app across page boundaries, and a duplicate key in
          // the grid is a React warning plus two tiles for one app.
          const seen = new Set(list.map((a) => a.app_id));
          const merged = [...list];
          for (const page of pages) {
            for (const a of (Array.isArray(page?.apps) ? page.apps : []) as StoreApp[]) {
              if (a && !seen.has(a.app_id)) {
                seen.add(a.app_id);
                merged.push(a);
              }
            }
          }
          setApps(merged);
          // Cached only once every page has landed: a half-fetched catalog
          // must never become the thing the next open paints from.
          catalogCache = {
            apps: merged,
            total: totalCount,
            pages: pageCount,
            at: Date.now(),
          };
          setLoading(false);
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
    // NOT `category`: the catalog is fetched once and narrowed in memory.
    // Re-fetching per category is what broke search inside a category, and it
    // also made every pill click cost a round trip.
  }, [enabled]);

  /**
   * ONE ranking pass over the WHOLE catalog, before any narrowing.
   *
   * Ranking first and filtering second is what makes a single search box
   * serve the whole store: the engine always sees all 77 apps, so the answer
   * to "what matches?" never depends on which pill happens to be selected.
   */
  const ranked = useMemo(() => {
    const docs = apps.map((a) =>
      storeAppToDoc(a, installedIds.has(a.app_id) || Boolean(a.is_installed)),
    );
    return searchDocs(docs, query).map((r) => r.doc.app);
    // `installedIds` is a Set rebuilt by the caller on every extension change;
    // depending on its size keeps this honest without depending on identity.
  }, [apps, query, installedIds]);

  /**
   * The category, applied in memory and matched on `category_id` ONLY.
   *
   * The raw `category` column is not canonical: the live catalog stores both
   * "Productivity" and "productivity", and "tools" and "development" are two
   * spellings of one category (developer-tools). The gateway resolves all of
   * that into `category_id`, which is the same value the category list keys
   * on -- so comparing anything else here would silently drop apps from their
   * own category.
   */
  const results = useMemo(() => {
    if (!category) return ranked;
    return ranked.filter((a) => (a.category_id || a.category) === category);
  }, [ranked, category]);

  /**
   * How many apps the query matches across the ENTIRE store, ignoring the
   * category.
   *
   * This is what turns an empty filtered grid from a dead end into a signpost:
   * "nothing in Analytics -- 6 elsewhere". Without it the UI can only say "no
   * results", which is the exact lie that made search-inside-a-category feel
   * broken.
   */
  const matchesEverywhere = ranked.length;

  const availableCount = useMemo(
    () => results.filter((a) => !installedIds.has(a.app_id) && !a.is_installed).length,
    [results, installedIds],
  );

  /**
   * True only when the catalog is genuinely larger than what we pulled.
   *
   * It used to be `pages > 1`, which was correct while the launcher fetched a
   * single page. Now that it pages through everything, that expression would
   * caption a COMPLETE 77-app store with "showing the first page" -- a false
   * apology for a limit that no longer applies. It fires only if the catalog
   * exceeds MAX_PAGES x PAGE_MAX.
   */
  return {
    results,
    catalog: apps,
    loading,
    total,
    availableCount,
    matchesEverywhere,
    resultsEverywhere: ranked,
    truncated: pages > MAX_PAGES,
  };
}

/**
 * The marketplace's own category list, with counts.
 *
 * Fetched once per launchpad opening rather than per keystroke: categories
 * are effectively static, and the row that renders them must not flicker
 * while someone types.
 */
export function useMarketplaceCategories(enabled: boolean) {
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);

  useEffect(() => {
    if (!enabled || categories.length > 0) return;
    const controller = new AbortController();

    fetch('/api/marketplace/categories', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!Array.isArray(data)) return;
        // Defensive: render only rows that can actually be clicked.
        setCategories(
          data.filter((c: MarketplaceCategory) => c && c.category && c.name),
        );
      })
      .catch(() => {
        /* the category row simply does not render; the store still works */
      });

    return () => controller.abort();
  }, [enabled, categories.length]);

  return categories;
}

/**
 * Install and uninstall, from the launcher.
 *
 * BOTH DIRECTIONS LIVE HERE because they are one decision from the user's
 * point of view -- the tile shows what you can do next, and doing it must not
 * mean leaving for the storefront. The route already supported DELETE; the
 * launcher simply never offered it, which is why an installed app used to be
 * hidden from the store rather than shown with a way back out.
 *
 * `imperal:extensions-changed` is what makes the rail, the drawer and the
 * launchpad's own installed section update without a reload -- the same event
 * the storefront card fires, so both paths behave identically.
 */
export function useInstallApp() {
  const [busyId, setBusyId] = useState<string | null>(null);

  const call = useCallback(async (appId: string, method: 'POST' | 'DELETE') => {
    setBusyId(appId);
    try {
      const res = await fetch(`/api/marketplace/apps/${appId}/install`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!res.ok) return false;
      // The catalog just changed underneath us: install counts move, and that
      // is the field the store sorts by. Without this the cache would keep
      // serving the pre-install list for up to its TTL -- the user would
      // install an app and watch the store insist nothing happened.
      invalidateMarketplaceCatalog();
      window.dispatchEvent(new Event('imperal:extensions-changed'));
      return true;
    } catch {
      return false;
    } finally {
      setBusyId(null);
    }
  }, []);

  const install = useCallback((appId: string) => call(appId, 'POST'), [call]);
  const uninstall = useCallback((appId: string) => call(appId, 'DELETE'), [call]);

  return { install, uninstall, busyId };
}
