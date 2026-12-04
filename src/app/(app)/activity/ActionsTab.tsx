'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useEvent } from '@/lib/use-events';
import type { ActionEntry, ActionsResponse, ChainAggregate, Extension, PerPurposeRow } from './types';
import { PURPOSE_ORDER, PURPOSE_COLOR, STATUS_CONFIG, getStatusConfig } from './constants';
import { parseLlmSteps } from './parsers';
import { appName, formatDuration, formatPrice, prettyModel, formatCost, aggregateLegacySteps, aggregateByChainId } from './formatters';

// ─── Actions Tab ────────────────────────────────────────────────────

export default function ActionsTab({ isAdmin = false }: { isAdmin?: boolean }) {
  const [actions, setActions] = useState<ActionEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<{ used: number; limit: number; completed?: number; failed?: number; cancelled?: number; partial_failure?: number; fabrication?: number; integrity_failure?: number } | null>(null);
  const [extensions, setExtensions] = useState<Extension[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [myOnly, setMyOnly] = useState(false);

  const [filterApp, setFilterApp] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [search, setSearch] = useState('');
  const [dateFrom, _setDateFrom] = useState(() => {
    if (typeof window !== 'undefined') return localStorage.getItem('imperal:activity:dateFrom') || '';
    return '';
  });
  const [dateFlash, setDateFlash] = useState('');
  // Guard: never allow dateFrom before registration date
  const setDateFrom = (v: string) => {
    if (minDate && v && v < minDate) {
      setDateFlash('from');
      setTimeout(() => setDateFlash(''), 800);
      v = minDate;
    }
    _setDateFrom(v);
  };
  const [dateTo, setDateTo] = useState(() => {
    if (typeof window !== 'undefined') return localStorage.getItem('imperal:activity:dateTo') || '';
    return '';
  });
  const [minDate, setMinDate] = useState('');

  // v5-44-FU-PANEL (2026-05-26) -- client-side roll-up of bg-task action_ledger
  // rows by chain_id so a chain parent row (app_id='chain') displays the
  // complete LLM aggregate. Recomputed on every actions[] change but cheap:
  // O(n) over the current page (max 50 rows).
  const chainAggregates = useMemo(() => aggregateByChainId(actions), [actions]);

  const perPage = 50;

  const pageRef = useRef(page);
  const filterAppRef = useRef(filterApp);
  const filterStatusRef = useRef(filterStatus);
  const searchRef = useRef(search);
  const dateFromRef = useRef(dateFrom);
  const dateToRef = useRef(dateTo);
  const myOnlyRef = useRef(myOnly);

  useEffect(() => { pageRef.current = page; }, [page]);
  useEffect(() => { filterAppRef.current = filterApp; }, [filterApp]);
  useEffect(() => { filterStatusRef.current = filterStatus; }, [filterStatus]);
  useEffect(() => { searchRef.current = search; }, [search]);
  useEffect(() => { dateFromRef.current = dateFrom; }, [dateFrom]);
  useEffect(() => { dateToRef.current = dateTo; }, [dateTo]);
  useEffect(() => { myOnlyRef.current = myOnly; }, [myOnly]);

  // Fetch user registration date from Auth Gateway (via admin users API)
  useEffect(() => {
    // Try getting created_at from user profile
    fetch('/api/me/profile')
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        const created = data?.created_at || '';
        if (created) {
          const d = created.split('T')[0];
          setMinDate(d);
          _setDateFrom(prev => prev || d);
        }
      })
      .catch(() => {});
  }, []);

  // BULLETPROOF: if dateFrom ever goes before registration, force it back
  useEffect(() => {
    if (minDate && dateFrom && dateFrom < minDate) {
      _setDateFrom(minDate);
      setDateFlash('from');
      setTimeout(() => setDateFlash(''), 800);
    }
  }, [dateFrom, minDate]);

  // BULLETPROOF: if dateTo ever goes before dateFrom, force it
  useEffect(() => {
    const mn = dateFrom || minDate;
    if (mn && dateTo && dateTo < mn) {
      setDateTo(mn);
      setDateFlash('to');
      setTimeout(() => setDateFlash(''), 800);
    }
  }, [dateTo, dateFrom, minDate]);

  // Persist date filters to localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (dateFrom) localStorage.setItem('imperal:activity:dateFrom', dateFrom);
    else localStorage.removeItem('imperal:activity:dateFrom');
    if (dateTo) localStorage.setItem('imperal:activity:dateTo', dateTo);
    else localStorage.removeItem('imperal:activity:dateTo');
  }, [dateFrom, dateTo]);

  useEffect(() => {
    fetch('/api/me/extensions')
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(data => setExtensions(data?.extensions || []))
      .catch(() => setExtensions([]));
  }, []);

  useEffect(() => {
    const scope = (isAdmin && !myOnly) ? 'platform' : 'user';
    const p = new URLSearchParams();
    p.set('scope', scope);
    if (dateFrom) p.set('from', dateFrom);
    if (dateTo) p.set('to', dateTo + 'T23:59:59');
    fetch(`/api/actions/stats?${p.toString()}`)
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(data => setStats(data))
      .catch(() => setStats(null));
  }, [myOnly, isAdmin, dateFrom, dateTo]);

  const fetchActions = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('per_page', String(perPage));
    if (filterApp) params.set('app_id', filterApp);
    if (filterStatus) params.set('status', filterStatus);
    if (search) params.set('search', search);
    if (dateFrom) params.set('from', dateFrom);
    if (dateTo) params.set('to', dateTo + 'T23:59:59');
    if (isAdmin && myOnly) params.set('my_only', 'true');

    try {
      const res = await fetch(`/api/actions?${params.toString()}`);
      if (!res.ok) throw new Error();
      const data: ActionsResponse = await res.json();
      setActions(parseLlmSteps(data.actions || []));
      setTotal(data.total || 0);
      if (data.stats) setStats(data.stats);
    } catch {
      setActions([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, filterApp, filterStatus, search, dateFrom, dateTo, myOnly]);

  useEffect(() => { fetchActions(); }, [fetchActions]);
  useEffect(() => { setPage(1); }, [filterApp, filterStatus, search, dateFrom, dateTo, myOnly]);

  const fetchActionsFromRefs = useCallback(async () => {
    const params = new URLSearchParams();
    params.set('page', String(pageRef.current));
    params.set('per_page', String(perPage));
    if (filterAppRef.current) params.set('app_id', filterAppRef.current);
    if (filterStatusRef.current) params.set('status', filterStatusRef.current);
    if (searchRef.current) params.set('search', searchRef.current);
    if (dateFromRef.current) params.set('from', dateFromRef.current);
    if (dateToRef.current) params.set('to', dateToRef.current + 'T23:59:59');
    if (isAdmin && myOnlyRef.current) params.set('my_only', 'true');

    try {
      const res = await fetch(`/api/actions?${params.toString()}`);
      if (!res.ok) throw new Error();
      const data: ActionsResponse = await res.json();
      setActions(parseLlmSteps(data.actions || []));
      setTotal(data.total || 0);
      if (data.stats) setStats(data.stats);
    } catch {}
  }, []);

  useEvent('hub', useCallback(() => {
    fetchActionsFromRefs();
  }, [fetchActionsFromRefs]));

  const totalPages = Math.ceil(total / perPage) || 1;

  function copyTraceId(id: string) {
    navigator.clipboard.writeText(id).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    }).catch(() => {});
  }

  const STATUS_FILTERS = ['completed', 'failed', 'partial_failure', 'cancelled', 'fabrication', 'integrity_failure'] as const;

  return (
    <>
      {/* Stats */}
      {stats && (
        <p className="text-xs text-zinc-500 mb-4">
          {stats.used}{(isAdmin && !myOnly) ? '' : (stats.limit > 0 ? ` / ${stats.limit}` : '')} actions{(isAdmin && !myOnly) ? ' (all users)' : ' this month'}
        </p>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="flex items-center gap-1 bg-zinc-800/50 rounded-lg p-0.5">
          <button
            onClick={() => setFilterApp('')}
            className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
              !filterApp ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            All
          </button>
          {[...extensions, { app_id: '__system__', name: 'System' }].map(ext => (
            <button
              key={ext.app_id}
              onClick={() => setFilterApp(ext.app_id)}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
                filterApp === ext.app_id ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {appName(ext.app_id)}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-zinc-800/50 rounded-lg p-0.5">
          {STATUS_FILTERS.map(s => {
            const cfg = getStatusConfig(s);
            const count = stats?.[s as keyof typeof stats] as number | undefined;
            const isZero = count === 0;
            return (
              <button
                key={s}
                onClick={() => setFilterStatus(filterStatus === s ? '' : s)}
                className={`px-2 py-1 text-xs rounded-md transition-colors ${
                  filterStatus === s ? `${cfg.badge} font-medium` : 'text-zinc-400 hover:text-zinc-200'
                } ${isZero ? 'opacity-30' : ''}`}
              >
                {cfg.label}{count != null ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        <input
 type="text"
 placeholder="Search actions..."
 value={search}
 onChange={e => setSearch(e.target.value)}
 className="field-chrome px-2.5 py-1 text-xs border rounded-lg text-body focus:outline-none focus:border-blue-500/50 w-44"
 />

        {isAdmin && (
          <button
            onClick={() => setMyOnly(!myOnly)}
            className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
              myOnly ? 'bg-blue-600/30 text-blue-400 border border-blue-500/40' : 'bg-zinc-800/50 text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {myOnly ? 'My Actions' : 'All Users'}
          </button>
        )}

        {/* Quick date buttons */}
        <div className="flex items-center gap-1 bg-zinc-800/50 rounded-lg p-0.5">
          {([
            ['Today', 0],
            ['Week', 7],
            ['Month', 30],
            ['Year', 365],
            ['All', -1],
          ] as [string, number][]).map(([label, days]) => {
            const today = new Date().toISOString().split('T')[0];
            const isActive = days === -1
              ? (!dateFrom && !dateTo)
              : days === 0
                ? (dateFrom === today && dateTo === today)
                : (() => { const d = new Date(); d.setDate(d.getDate() - days); return dateFrom === d.toISOString().split('T')[0] && dateTo === today; })();
            return (
              <button
                key={label}
                onClick={() => {
                  if (days === -1) { setDateFrom(''); setDateTo(''); return; }
                  const t = new Date().toISOString().split('T')[0];
                  if (days === 0) { setDateFrom(t); setDateTo(t); return; }
                  const d = new Date(); d.setDate(d.getDate() - days);
                  const from = d.toISOString().split('T')[0];
                  setDateFrom(minDate && from < minDate ? minDate : from);
                  setDateTo(t);
                }}
                className={`px-2 py-1 text-[10px] rounded-md transition-colors ${
                  isActive ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <input
 type="date"
 value={dateFrom}
 min={minDate}
 max={dateTo || undefined}
 onChange={e => {
 const v = e.target.value;
 if (minDate && v < minDate) {
 e.target.value = minDate;
 setDateFrom(minDate);
 setDateFlash('from');
 setTimeout(() => setDateFlash(''), 800);
 return;
 }
 setDateFrom(v);
 }}
 onBlur={e => {
 if (minDate && e.target.value && e.target.value < minDate) {
 e.target.value = minDate;
 setDateFrom(minDate);
 }
 }}
 className={`field-chrome px-2 py-1 text-xs border rounded-lg text-body focus:outline-none transition-colors ${
 dateFlash === 'from' ? 'border-red-500 bg-red-900/20' : ' focus:border-blue-500/50'
 }`}
 />
        <span className="text-zinc-600 text-xs">to</span>
        <input
 type="date"
 value={dateTo}
 min={dateFrom || minDate}
 max={new Date().toISOString().split('T')[0]}
 onChange={e => {
 let v = e.target.value;
 const mn = dateFrom || minDate;
 if (mn && v && v < mn) {
 setDateFlash('to');
 setTimeout(() => setDateFlash(''), 800);
 v = mn;
 }
 setDateTo(v);
 }}
 className={`field-chrome px-2 py-1 text-xs border rounded-lg text-body focus:outline-none transition-colors ${dateFlash === 'to' ? 'border-red-500 bg-red-900/20' : ' focus:border-blue-500/50'}`}
 />
        {(dateFrom || dateTo) && (
          <button
            onClick={() => { setDateFrom(''); setDateTo(''); }}
            className="text-[10px] text-zinc-500 hover:text-zinc-300 transition-colors"
            title="Clear dates"
          >
            ✕
          </button>
        )}
      </div>

      {/* Action list */}
      <div className="flex-1 min-h-0 overflow-y-auto rounded-lg border border-zinc-800/50">
        {loading && (
          <div className="flex items-center justify-center py-12 text-zinc-500">
            <svg className="w-5 h-5 animate-spin mr-2" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Loading...
          </div>
        )}

        {!loading && actions.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-zinc-600">
            <svg className="w-8 h-8 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            <span className="text-sm">
              {filterStatus ? `No ${getStatusConfig(filterStatus).label} actions found` : 'No actions found'}
            </span>
          </div>
        )}

        {!loading && actions.map(action => {
          const statusCfg = getStatusConfig(action.status);
          return (
            <div key={action.trace_id} className="border-b border-zinc-800/50 last:border-b-0">
              {/* Clicking anywhere on the row toggles expand */}
              <div
                className="flex items-center gap-3 px-4 py-2.5 hover:bg-zinc-800/30 transition-colors cursor-pointer"
                onClick={() => setExpandedId(expandedId === action.trace_id ? null : action.trace_id)}
              >
                {/* Status icon */}
                <div className="shrink-0">
                  {action.status === 'completed' && (
                    <svg className="w-4 h-4 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                  {action.status === 'failed' && (
                    <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  )}
                  {action.status === 'cancelled' && (
                    <div className="w-4 h-4 flex items-center justify-center">
                      <div className="w-2.5 h-2.5 rounded-full bg-zinc-600" />
                    </div>
                  )}
                  {action.status === 'partial_failure' && (
                    <svg className="w-4 h-4 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                    </svg>
                  )}
                  {action.status === 'fabrication' && (
                    <svg className="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                    </svg>
                  )}
                  {action.status === 'integrity_failure' && (
                    <svg className="w-4 h-4 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                  )}
                </div>

                {/* Status badge */}
                <span className={`shrink-0 px-1.5 py-0.5 text-[10px] rounded font-medium ${statusCfg.badge}`}>
                  {statusCfg.label}
                </span>

                <button
                  onClick={e => { e.stopPropagation(); copyTraceId(action.trace_id); }}
                  className="shrink-0 text-[10px] font-mono text-zinc-500 hover:text-zinc-300 transition-colors w-20 truncate text-left"
                  title={action.trace_id}
                >
                  {copiedId === action.trace_id ? 'Copied!' : action.trace_id.slice(0, 12)}
                </button>

                <div className="flex-1 min-w-0 flex items-center gap-1.5 flex-wrap">
                  <span className={`text-xs ${action.app_id === '__system__' ? 'text-emerald-400' : 'text-zinc-300'}`}>
                    {action.tool_name === 'navigate' ? 'Navigate' : appName(action.app_id)}
                  </span>
                  <span className="text-zinc-600">/</span>
                  <span className="text-xs text-zinc-400">{action.tool_name}</span>
                  {action.intent_type === 'automation' && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-900/30 text-purple-400 border border-purple-800/40">
                      agent
                    </span>
                  )}
                  {action.message_preview && (
                    <p className="w-full text-[10px] text-zinc-600 truncate mt-0.5">{action.message_preview}</p>
                  )}
                </div>

                {/* Model */}
                {(() => {
                  const exec = action.llm_steps?.find(s => s.purpose === 'execution' || s.purpose === 'chat');
                  const model = exec?.model || action.llm_execution_model || action.llm_model || '';
                  if (!model) return null;
                  return (
                    <span className="shrink-0 text-[10px] text-blue-400/70 w-28 truncate" title={`${action.llm_provider || ''}/${model}`}>
                      {prettyModel(model)}
                    </span>
                  );
                })()}
                <span className="shrink-0 text-[10px] text-zinc-600 w-24 truncate" title={action.worker_id || 'unknown'}>
                  {action.worker_id || 'unknown'}
                </span>

                <span className="shrink-0 text-[10px] text-zinc-500 tabular-nums w-12 text-right">
                  {formatDuration(action.duration_ms)}
                </span>

                <span className={`shrink-0 text-[10px] tabular-nums w-14 text-right ${
                  action.status === 'failed' ? 'text-zinc-600' : 'text-zinc-400'
                }`}>
                  {action.status === 'failed' ? 'FREE' : formatPrice(action.price)}
                </span>

                <span className="shrink-0 text-[10px] text-zinc-600 w-28 text-right">
                  {new Date(action.created_at).toLocaleString(undefined, {
                    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                  })}
                </span>
              </div>

              {expandedId === action.trace_id && (
                <div className="px-4 pb-3 pt-1 bg-zinc-800/20 border-t border-zinc-800/30">
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px]">
                    {/* Identity */}
                    <div>
                      <span className="text-zinc-600">user:</span>{' '}
                      <span className="text-zinc-300 font-mono">{action.user_id || '-'}</span>
                    </div>
                    <div>
                      <span className="text-zinc-600">worker:</span>{' '}
                      <span className="text-zinc-300">{action.worker_id || 'unknown'}</span>
                    </div>
                    {/* Sprint 4.1 (2026-04-28), full per-purpose table (replaces 3-line IIFE).
                        Spans both grid columns; falls back to llm_steps aggregation for legacy rows. */}
                    <div className="col-span-2 mt-2 mb-2">
                      {(() => {
                        // v5-44-FU-PANEL: if this is a chain parent row AND we have
                        // rolled-up sub-task rows in the same page, swap to the
                        // aggregate so totals reflect the WHOLE chain, not just
                        // the sync-snapshot captured at promotion time.
                        const chainAgg: ChainAggregate | undefined =
                          action.app_id === 'chain' && action.chain_id
                            ? chainAggregates.get(action.chain_id)
                            : undefined;
                        const useChainAggregate =
                          chainAgg !== undefined && chainAgg.step_count > 0;

                        const perPurpose: Record<string, PerPurposeRow> =
                          useChainAggregate
                            ? chainAgg!.per_purpose
                            : (action.llm_per_purpose && Object.keys(action.llm_per_purpose).length > 0)
                              ? action.llm_per_purpose
                              : aggregateLegacySteps(action.llm_steps);

                        // Sprint 4.1 hotfix (2026-04-28), tertiary fallback for VERY legacy
                        // action_ledger rows where llm_steps was never populated but the
                        // top-level llm_model column is set. Without this synth row, the
                        // empty-state branch fires and the user sees 'No LLM calls' even
                        // though the action used an LLM (model name in legacy column).
                        const isLegacyOnly =
                          Object.keys(perPurpose).length === 0 && !!action.llm_model;
                        if (isLegacyOnly) {
                          // Legacy data: only combined total captured.
                          // Set total_tokens explicitly; in/out stay undefined → '—'.
                          perPurpose.execution = {
                            provider: action.llm_provider || '',
                            model: action.llm_model,
                            input_tokens: undefined,
                            output_tokens: undefined,
                            total_tokens: action.llm_total_tokens,
                            cost_usd: undefined,
                            is_byollm: false,
                            calls: undefined,
                          };
                        }

                        const ordered: Array<{ purpose: string } & PerPurposeRow> = [];
                        for (const p of PURPOSE_ORDER) {
                          const row = perPurpose[p];
                          if (row && (row.model || row.input_tokens || row.output_tokens)) {
                            ordered.push({ purpose: p, ...row });
                          }
                        }
                        // Forward-compat: append unknown purposes after the 5 known ones.
                        for (const p of Object.keys(perPurpose)) {
                          if (!(PURPOSE_ORDER as readonly string[]).includes(p)) {
                            const row = perPurpose[p];
                            if (row) ordered.push({ purpose: p, ...row });
                          }
                        }

                        if (ordered.length === 0) {
                          return (
                            <div className="text-[11px] text-zinc-500 italic">
                              No LLM calls, cached or system-only action.
                            </div>
                          );
                        }

                        const sumIn = ordered.reduce((s, r) => s + (r.input_tokens || 0), 0);
                        const sumOut = ordered.reduce((s, r) => s + (r.output_tokens || 0), 0);
                        const sumTotal = ordered.reduce((s, r) => {
                          const t = r.total_tokens != null ? r.total_tokens
                            : (r.input_tokens != null || r.output_tokens != null)
                              ? (r.input_tokens || 0) + (r.output_tokens || 0)
                              : 0;
                          return s + t;
                        }, 0);
                        const totalCost = useChainAggregate
                          ? chainAgg!.total_llm_cost_usd
                          : action.llm_total_cost_usd;
                        const isByollm = useChainAggregate
                          ? chainAgg!.is_byollm_chain
                          : !!action.is_byollm_chain;
                        const hasAnyCost = ordered.some(r => r.cost_usd !== undefined);

                        return (
                          <div className="overflow-x-auto">
                            {isLegacyOnly && (
                              <div className="mb-1 text-[10px] text-zinc-500 italic">
                                Pre-Sprint-4 audit data, only combined total tokens captured;
                                input/output split + per-purpose breakdown unavailable for this action.
                              </div>
                            )}
                            {useChainAggregate && (
                              <div className="mb-1 text-[10px] text-cyan-500/80 italic">
                                📊 Chain roll-up: aggregated across {chainAgg!.step_count}{' '}
                                {chainAgg!.step_count === 1 ? 'sub-task' : 'sub-tasks'}{' '}
                                ({chainAgg!.total_llm_calls} LLM call{chainAgg!.total_llm_calls === 1 ? '' : 's'} total).
                                Includes bg-task LLM work that completed after the chain row was rendered (v5-44-FU-PANEL).
                              </div>
                            )}
                            <table className="w-full text-[11px] tabular-nums">
                              <thead>
                                <tr className="text-zinc-600 text-[10px] uppercase border-b border-zinc-800/40">
                                  <th className="text-left py-1 pr-3">Purpose</th>
                                  <th className="text-left py-1 pr-3">Provider</th>
                                  <th className="text-left py-1 pr-3">Model</th>
                                  <th className="text-right py-1 pr-3">Tokens In</th>
                                  <th className="text-right py-1 pr-3">Tokens Out</th>
                                  <th className="text-right py-1 pr-3">Total</th>
                                  <th className="text-right py-1">Cost (USD)</th>
                                </tr>
                              </thead>
                              <tbody>
                                {ordered.map((row) => (
                                  <tr key={row.purpose} className="border-b border-zinc-800/20">
                                    <td className={`py-1 pr-3 ${PURPOSE_COLOR[row.purpose] || 'text-zinc-400'}`}>
                                      {row.purpose}
                                    </td>
                                    <td className="py-1 pr-3 text-zinc-400">{row.provider || '—'}</td>
                                    <td className="py-1 pr-3 text-zinc-300">
                                      {row.model ? prettyModel(row.model) : '—'}
                                    </td>
                                    <td className="py-1 pr-3 text-right text-zinc-300">
                                      {row.input_tokens != null ? row.input_tokens.toLocaleString() : '—'}
                                    </td>
                                    <td className="py-1 pr-3 text-right text-zinc-300">
                                      {row.output_tokens != null ? row.output_tokens.toLocaleString() : '—'}
                                    </td>
                                    <td className="py-1 pr-3 text-right text-zinc-300">
                                      {(() => {
                                        const t = row.total_tokens != null ? row.total_tokens
                                          : (row.input_tokens != null || row.output_tokens != null)
                                            ? (row.input_tokens || 0) + (row.output_tokens || 0)
                                            : null;
                                        return t != null ? t.toLocaleString() : '—';
                                      })()}
                                    </td>
                                    <td className={`py-1 text-right ${
                                      row.is_byollm ? 'text-purple-400 italic'
                                        : row.cost_usd === undefined ? 'text-zinc-600'
                                        : 'text-emerald-400'
                                    }`}>
                                      {formatCost(row.cost_usd, !!row.is_byollm)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr className="text-zinc-400 border-t border-zinc-800/50">
                                  <td colSpan={3} className="py-1.5 text-zinc-500 italic">
                                    Total
                                  </td>
                                  <td className="py-1.5 pr-3 text-right">
                                    {sumIn.toLocaleString()}
                                  </td>
                                  <td className="py-1.5 pr-3 text-right">
                                    {sumOut.toLocaleString()}
                                  </td>
                                  <td className="py-1.5 pr-3 text-right text-zinc-200">
                                    {sumTotal.toLocaleString()}
                                  </td>
                                  <td className={`py-1.5 text-right ${
                                    isByollm ? 'text-purple-400'
                                      : !hasAnyCost ? 'text-zinc-600'
                                      : 'text-emerald-400'
                                  }`}>
                                    {!hasAnyCost ? '—' : `$${(totalCost || 0).toFixed(4)}`}
                                    {isByollm ? (
                                      <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-purple-900/30 text-purple-400 border border-purple-800/40">
                                        BYOLLM
                                      </span>
                                    ) : null}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>
                        );
                      })()}
                    </div>
                    <div>
                      <span className="text-zinc-600">tenant:</span>{' '}
                      <span className="text-zinc-300">{action.tenant_id || 'default'}</span>
                    </div>

                    {/* Action */}
                    <div>
                      <span className="text-zinc-600">action_type:</span>{' '}
                      <span className={`${
                        action.action_type === 'destructive' ? 'text-red-400' :
                        action.action_type === 'write' ? 'text-yellow-400' : 'text-zinc-300'
                      }`}>{action.action_type || 'read'}</span>
                    </div>
                    {action.intent_type && (
                      <div>
                        <span className="text-zinc-600">intent:</span>{' '}
                        <span className="text-zinc-300">{action.intent_type}</span>
                      </div>
                    )}

                    {/* Status */}
                    <div>
                      <span className="text-zinc-600">status:</span>{' '}
                      <span className={statusCfg.text}>{action.status}</span>
                    </div>

                    {/* Execution */}
                    <div>
                      <span className="text-zinc-600">trace_id:</span>{' '}
                      <span className="text-zinc-300 font-mono">{action.trace_id}</span>
                    </div>
                    {action.chain_id && (() => {
                      const agg = chainAggregates.get(action.chain_id);
                      const isParent = action.app_id === 'chain';
                      const hasSubs = isParent && agg && agg.step_count > 0;
                      return (
                        <div>
                          <span className="text-zinc-600">chain_id:</span>{' '}
                          <span className="text-zinc-300 font-mono">{action.chain_id}</span>
                          {hasSubs && (
                            <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-cyan-900/30 text-cyan-400 border border-cyan-800/40">
                              +{agg!.step_count} step{agg!.step_count === 1 ? '' : 's'} rolled-up
                            </span>
                          )}
                        </div>
                      );
                    })()}
                    {action.parent_task_id && (
                      <div>
                        <span className="text-zinc-600">parent_task:</span>{' '}
                        <span className="text-zinc-300 font-mono">{action.parent_task_id}</span>
                      </div>
                    )}
                    <div>
                      <span className="text-zinc-600">duration:</span>{' '}
                      <span className="text-zinc-300 tabular-nums">{action.duration_ms != null ? `${action.duration_ms}ms` : '-'}</span>
                    </div>
                    {action.heartbeat_count != null && action.heartbeat_count > 0 && (
                      <div>
                        <span className="text-zinc-600">heartbeats:</span>{' '}
                        <span className="text-zinc-300 tabular-nums">{action.heartbeat_count}</span>
                      </div>
                    )}

                    {/* Result */}
                    {action.result_preview && (
                      <div className="col-span-2">
                        <span className="text-zinc-600">result:</span>{' '}
                        <span className="text-zinc-400">{action.result_preview}</span>
                      </div>
                    )}
                    {(action.error_message || action.error) && (
                      <div className="col-span-2">
                        <span className="text-red-400">error:</span>{' '}
                        <span className="text-red-300">{action.error_message || action.error}</span>
                      </div>
                    )}

                    {/* Billing */}
                    {action.tokens_used != null && action.tokens_used > 0 && (
                      <div>
                        <span className="text-zinc-600">tokens:</span>{' '}
                        <span className="text-zinc-300 tabular-nums">{action.tokens_used.toLocaleString()}</span>
                      </div>
                    )}
                    {action.action_price != null && action.action_price > 0 && (
                      <div>
                        <span className="text-zinc-600">price:</span>{' '}
                        <span className="text-zinc-300 tabular-nums">
                          ${action.action_price?.toFixed(4)} action + ${action.platform_fee?.toFixed(4) || '0.0000'} fee
                          {action.extension_price ? ` + $${action.extension_price.toFixed(4)} ext` : ''}
                        </span>
                      </div>
                    )}

                    {/* Security */}
                    {action.user_scopes && action.user_scopes.length > 0 && (
                      <div className="col-span-2">
                        <span className="text-zinc-600">scopes:</span>{' '}
                        <span className="text-zinc-400 font-mono text-[10px]">{action.user_scopes.join(', ')}</span>
                      </div>
                    )}
                    {action.checked_scopes && action.checked_scopes.length > 0 && (
                      <div className="col-span-2">
                        <span className="text-zinc-600">checked:</span>{' '}
                        <span className="text-zinc-400 font-mono text-[10px]">{action.checked_scopes.join(', ')}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-1 mt-3">
          <button
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
            className="px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200 disabled:text-subtle disabled:cursor-not-allowed transition-colors"
          >
            &laquo;
          </button>
          {Array.from({ length: Math.min(7, totalPages) }, (_, i) => {
            let p: number;
            if (totalPages <= 7) {
              p = i + 1;
            } else if (page <= 4) {
              p = i + 1;
            } else if (page >= totalPages - 3) {
              p = totalPages - 6 + i;
            } else {
              p = page - 3 + i;
            }
            return (
              <button
                key={p}
                onClick={() => setPage(p)}
                className={`w-7 h-7 flex items-center justify-center text-xs rounded transition-colors ${
                  p === page ? 'bg-blue-600 text-white' : 'text-zinc-400 hover:bg-zinc-800'
                }`}
              >
                {p}
              </button>
            );
          })}
          <button
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200 disabled:text-subtle disabled:cursor-not-allowed transition-colors"
          >
            &raquo;
          </button>
        </div>
      )}
    </>
  );
}
