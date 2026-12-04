'use client';
import { useState, useEffect, useRef, useCallback, type ReactNode } from 'react';

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

export interface FilterOption {
  key: string;
  label: string;
  values: { value: string; label: string }[];
}

export interface CardListProps<T> {
  items: T[];
  renderCollapsed: (item: T, isExpanded: boolean) => ReactNode;
  renderExpanded: (item: T) => ReactNode;
  searchFn: (item: T, query: string) => boolean;
  filterOptions?: FilterOption[];
  filterFn?: (item: T, filters: Record<string, string>) => boolean;
  onLoadMore?: () => void;
  hasMore?: boolean;
  createLabel?: string;
  onCreate?: () => void;
  emptyMessage?: string;
  getId: (item: T) => string;
  focusId?: string | null;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export default function CardList<T>({
  items,
  renderCollapsed,
  renderExpanded,
  searchFn,
  filterOptions,
  filterFn,
  onLoadMore,
  hasMore,
  createLabel,
  onCreate,
  emptyMessage = 'No items found',
  getId,
  focusId,
}: CardListProps<T>) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Debounced search (300ms)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  // Focus support: auto-expand, scroll, highlight for 3s
  useEffect(() => {
    if (!focusId) return;
    setExpandedId(focusId);
    setHighlightId(focusId);
    // Scroll into view after a tick (DOM needs to update)
    requestAnimationFrame(() => {
      cardRefs.current[focusId]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    const t = setTimeout(() => setHighlightId(null), 3000);
    return () => clearTimeout(t);
  }, [focusId]);

  // Filter + search
  const filtered = items.filter((item) => {
    if (debouncedQuery && !searchFn(item, debouncedQuery)) return false;
    if (filterFn && Object.values(filters).some(Boolean) && !filterFn(item, filters)) return false;
    return true;
  });

  const toggle = useCallback(
    (id: string) => setExpandedId((prev) => (prev === id ? null : id)),
    [],
  );

  const setFilter = useCallback((key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const clearFilter = useCallback((key: string) => {
    setFilters((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const activeFilters = Object.entries(filters).filter(([, v]) => v);

  /* ---------------------------------------------------------------- */
  /*  Render                                                           */
  /* ---------------------------------------------------------------- */

  return (
    <div className="flex flex-col h-full min-w-0">
      {/* ---- Header: search + create ---- */}
      <div className="flex items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-0">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
 type="text"
 value={query}
 onChange={(e) => setQuery(e.target.value)}
 placeholder="Search..."
 className="field-chrome w-full pl-9 pr-3 py-2 rounded-lg border text-body text-sm focus:border-blue-500 focus:outline-none transition-colors"
 />
        </div>
        {onCreate && createLabel && (
          <button
            onClick={onCreate}
            className="flex-shrink-0 px-3 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-sm font-medium text-white transition-colors whitespace-nowrap"
          >
            + {createLabel}
          </button>
        )}
      </div>

      {/* ---- Filter dropdowns ---- */}
      {filterOptions && filterOptions.length > 0 && (
        <div className="flex items-center gap-2 mb-3 overflow-x-auto md:flex-wrap whitespace-nowrap pb-1">
          {filterOptions.map((opt) => (
            <select
              key={opt.key}
              value={filters[opt.key] || ''}
              onChange={(e) => (e.target.value ? setFilter(opt.key, e.target.value) : clearFilter(opt.key))}
              className="px-2 py-1.5 rounded-md bg-zinc-800 border border-zinc-700 text-zinc-300 text-xs focus:border-blue-500 focus:outline-none transition-colors"
            >
              <option value="">{opt.label}</option>
              {opt.values.map((v) => (
                <option key={v.value} value={v.value}>{v.label}</option>
              ))}
            </select>
          ))}

          {/* Active filter chips */}
          {activeFilters.map(([key, value]) => {
            const opt = filterOptions.find((o) => o.key === key);
            const label = opt?.values.find((v) => v.value === value)?.label || value;
            return (
              <span
                key={key}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-blue-900/30 text-blue-300 border border-blue-800/50 text-xs"
              >
                {label}
                <button onClick={() => clearFilter(key)} className="hover:text-body transition-colors">&times;</button>
              </span>
            );
          })}
        </div>
      )}

      {/* ---- Card list (scrollable) ---- */}
      <div className="flex-1 overflow-y-auto min-h-0 space-y-2 pr-1">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4">
            <div className="w-12 h-12 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center mb-4">
              <svg className="w-6 h-6 text-zinc-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
              </svg>
            </div>
            <p className="text-zinc-400 text-sm">{emptyMessage}</p>
          </div>
        ) : (
          filtered.map((item) => {
            const id = getId(item);
            const isExpanded = expandedId === id;
            const isFocused = highlightId === id;

            return (
              <div
                key={id}
                ref={(el) => { cardRefs.current[id] = el; }}
                className={`rounded-lg border transition-all duration-200 ${
                  isFocused
                    ? 'border-blue-500 bg-blue-500/5 ring-1 ring-blue-500/30'
                    : isExpanded
                      ? 'border-zinc-600 bg-zinc-800/50'
                      : 'border-zinc-700/50 bg-zinc-800/30 hover:border-zinc-600'
                }`}
              >
                {/* Collapsed row (always visible) */}
                <button
                  type="button"
                  onClick={() => toggle(id)}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-left cursor-pointer"
                >
                  <span
                    className={`text-zinc-500 text-xs flex-shrink-0 transition-transform duration-200 ${
                      isExpanded ? 'rotate-90' : ''
                    }`}
                  >
                    &#9656;
                  </span>
                  <div className="flex-1 min-w-0">
                    {renderCollapsed(item, isExpanded)}
                  </div>
                </button>

                {/* Expanded content */}
                {isExpanded && (
                  <div className="px-3 pb-3 border-t border-zinc-700/50">
                    {renderExpanded(item)}
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Load more */}
        {hasMore && onLoadMore && (
          <button
            onClick={onLoadMore}
            className="w-full py-2 text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            Load more...
          </button>
        )}
      </div>

      {/* ---- Footer ---- */}
      <div className="pt-2 mt-2 border-t border-zinc-800 text-xs text-zinc-500">
        {filtered.length} of {items.length} items
      </div>
    </div>
  );
}
