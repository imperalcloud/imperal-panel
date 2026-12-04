'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import AppCard, { formatNumber } from '@/components/marketplace/AppCard';
import type { MarketplaceApp, MarketplaceListResponse, MarketplaceStats } from '@/lib/marketplace';

const SORT_OPTIONS = [
  { value: 'actions', label: 'Most Actions' },
  { value: 'installs', label: 'Most Installs' },
  { value: 'rating', label: 'Highest Rated' },
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'A-Z' },
];

// Icons and labels come from the API (GET /v1/marketplace/categories), which
// serves them per category id and per language.
//
// There used to be a hard-coded emoji map here, keyed by the raw stored
// string. That is what produced the duplicate chips: a value stored as
// `system` hit the map and rendered decorated, while `System` missed the
// exact-match lookup and rendered bare, so ONE category appeared twice. The
// map is deliberately gone — decoration is not the client's business.

interface Props {
  featured: MarketplaceApp[];
  // `category` is the id you filter by; `name`/`icon` are display fields the
  // API supplies per language. They are optional so an older gateway (which
  // returns only category+count) still renders, falling back to the id.
  categories: Array<{
    category: string;
    count: number;
    name?: string;
    icon?: string;
    group?: string;
    group_name?: string;
  }>;
  initialListing: MarketplaceListResponse;
  stats?: MarketplaceStats;
  initialSearch: string;
  initialCategory: string;
  initialSort: string;
}

export default function MarketplaceBrowse({
  categories,
  initialListing,
  initialSearch,
  initialCategory,
  initialSort,
  stats,
}: Props) {
  const router = useRouter();
  const [search, setSearch] = useState(initialSearch);
  const [category, setCategory] = useState(initialCategory);
  const [sort, setSort] = useState(initialSort);
  const [listing, setListing] = useState(initialListing);
  const [loading, setLoading] = useState(false);

  const doSearch = useCallback(async (s: string, cat: string, srt: string, page = 1) => {
    setLoading(true);
    const sp = new URLSearchParams();
    if (s) sp.set('search', s);
    if (cat) sp.set('category', cat);
    if (srt && srt !== 'actions') sp.set('sort', srt);
    if (page > 1) sp.set('page', String(page));

    const qs = sp.toString();
    router.replace(`/marketplace${qs ? '?' + qs : ''}`, { scroll: false });

    try {
      const res = await fetch(`/api/marketplace/apps?${sp}`);
      if (res.ok) setListing(await res.json());
    } finally {
      setLoading(false);
    }
  }, [router]);

  // Debounced live search, fires as the user types (no Enter needed). Skip the
  // first mount so the SSR initialListing isn't clobbered on hydration.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => doSearch(search, category, sort), 300);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const totalApps = categories.reduce((s, c) => s + c.count, 0);

  return (
    <div className="h-full flex flex-col overflow-hidden bg-app">
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-[1200px] mx-auto px-7">
          {/* header */}
          <div className="pt-[38px]">
            <h1 className="text-[34px] font-bold tracking-[-0.5px] text-gray-100">Marketplace</h1>
            <div className="text-gray-400 text-[15px] mt-[6px]">Explore AI-powered tools for your workflow</div>
          </div>

          {/* stats */}
          {stats && (
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 mt-5 sm:mt-[30px]">
              <div className="bg-gray-900 border border-gray-800 rounded-[14px] px-3 py-4 sm:px-6 sm:py-[22px] min-w-0">
                <div className="text-[22px] sm:text-[30px] font-bold tracking-[-0.5px] text-gray-100 leading-none truncate">{formatNumber(stats.total_apps)}</div>
                <div className="text-gray-600 text-[10px] sm:text-[11px] tracking-[0.5px] sm:tracking-[1px] uppercase mt-1.5 leading-tight">Apps</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-[14px] px-3 py-4 sm:px-6 sm:py-[22px] min-w-0">
                <div className="text-[22px] sm:text-[30px] font-bold tracking-[-0.5px] text-gray-100 leading-none truncate">{formatNumber(stats.total_installs)}</div>
                <div className="text-gray-600 text-[10px] sm:text-[11px] tracking-[0.5px] sm:tracking-[1px] uppercase mt-1.5 leading-tight">Installs</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-[14px] px-3 py-4 sm:px-6 sm:py-[22px] min-w-0">
                <div className="text-[22px] sm:text-[30px] font-bold tracking-[-0.5px] text-gray-100 leading-none truncate">{formatNumber(stats.total_actions)}</div>
                <div className="text-gray-600 text-[10px] sm:text-[11px] tracking-[0.5px] sm:tracking-[1px] uppercase mt-1.5 leading-tight">Actions Performed</div>
              </div>
            </div>
          )}

          {/* search */}
          <div className="mt-[22px] flex items-center gap-3 bg-gray-900 border border-gray-800 rounded-[12px] px-4 h-[50px] focus-within:border-blue-500 transition-colors">
            <svg className="w-[18px] h-[18px] text-gray-400" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" />
            </svg>
            <input
 type="text"
 value={search}
 onChange={(e) => setSearch(e.target.value)}
 onKeyDown={(e) => { if (e.key === 'Enter') doSearch(search, category, sort); }}
 placeholder="Search apps…"
 className="field-chrome flex-1 bg-transparent border-none outline-none text-body text-[15px]"
 />
            {search && (
              <button
                type="button"
                onClick={() => { setSearch(''); doSearch('', category, sort); }}
                className="text-gray-400 hover:text-gray-100"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {/* filters: compact category chips + sort */}
          <div className="flex items-center justify-between gap-3 mt-5 flex-wrap">
            <div className="flex gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => { setCategory(''); doSearch(search, '', sort); }}
                className={
                  !category
                    ? 'inline-flex items-center gap-1.5 cursor-pointer bg-blue-600 border border-blue-600 text-white px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all'
                    : 'inline-flex items-center gap-1.5 cursor-pointer bg-surface-1 border border-hair text-muted px-3.5 py-1.5 rounded-full text-xs font-medium transition-all hover:border-strong hover:text-body'
                }
              >
                All ({totalApps})
              </button>
              {categories.map((c) => {
                const active = category === c.category;
                return (
                  <button
                    key={c.category}
                    type="button"
                    onClick={() => { setCategory(c.category); doSearch(search, c.category, sort); }}
                    className={
                      active
                        ? 'inline-flex items-center gap-1.5 cursor-pointer bg-blue-600 border border-blue-600 text-white px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition-all'
                        : 'inline-flex items-center gap-1.5 cursor-pointer bg-surface-1 border border-hair text-muted px-3.5 py-1.5 rounded-full text-xs font-medium capitalize transition-all hover:border-strong hover:text-body'
                    }
                  >
                    {c.icon && <span aria-hidden="true">{c.icon}</span>}
                    <span>{c.name || c.category}</span>
                    <span className="opacity-70">({c.count})</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 bg-surface-1 border border-hair text-body px-3 py-1.5 rounded-xl text-xs shrink-0">
              <span className="text-subtle">Sort:</span>
              <select
                value={sort}
                onChange={(e) => { setSort(e.target.value); doSearch(search, category, e.target.value); }}
                className="bg-transparent border-none outline-none text-body text-xs cursor-pointer [&>option]:bg-surface-1"
              >
                {SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* grid */}
          <div className="mt-5 pb-12">
            {loading ? (
              <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr))]">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-52 rounded-2xl bg-surface-1 border border-hair animate-pulse" />
                ))}
              </div>
            ) : listing.apps.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="w-14 h-14 rounded-full bg-surface-1 border border-hair flex items-center justify-center mb-4">
                  <svg className="w-7 h-7 text-subtle" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
                <p className="text-muted text-sm mb-1">No apps found</p>
                <p className="text-subtle text-xs">Try different search terms or category</p>
              </div>
            ) : (
              <>
                <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr))]">
                  {listing.apps.map((app) => (
                    <AppCard key={app.app_id} app={app} />
                  ))}
                </div>

                {listing.pages > 1 && (
                  <div className="flex items-center justify-center gap-2 mt-8">
                    {listing.page > 1 && (
                      <button
                        type="button"
                        onClick={() => doSearch(search, category, sort, listing.page - 1)}
                        className="px-3 py-1.5 rounded-[10px] bg-surface-1 border border-hair text-muted text-xs hover:bg-surface-2 hover:text-body transition-colors"
                      >
                        Previous
                      </button>
                    )}
                    <span className="text-xs text-subtle">
                      Page {listing.page} of {listing.pages}
                    </span>
                    {listing.page < listing.pages && (
                      <button
                        type="button"
                        onClick={() => doSearch(search, category, sort, listing.page + 1)}
                        className="px-3 py-1.5 rounded-[10px] bg-surface-1 border border-hair text-muted text-xs hover:bg-surface-2 hover:text-body transition-colors"
                      >
                        Next
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
