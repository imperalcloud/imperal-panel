'use client';

import { useState, useEffect, useCallback } from 'react';
import { useEvent } from '@/lib/use-events';

interface Extension {
  app_id: string;
  name: string;
  version?: string;
  author?: string;
  description?: string;
  is_owner?: boolean;
  owner_id?: string;
}

interface ExtensionStats {
  actions_this_month?: number;
  total_actions?: number;
  users?: number;
  success_rate?: number;
  avg_duration_ms?: number;
  revenue_this_month?: number;
  revenue?: number;
  action_price?: number;
  extension_price?: number;
  top_actions?: { name: string; count: number }[];
  by_function?: { tool_name: string; total: number; completed: number; avg_duration_ms: number }[];
  llm_calls?: number;
  llm_tokens?: number;
  by_model?: { provider: string; model: string; calls: number; tokens: number }[];
}

function appName(id: string): string {
  const m: Record<string, string> = { mail: 'Mail Client', notes: 'Notes', admin: 'Admin', 'sharelock-v2': 'Sharelock' };
  return m[id] || id;
}

/** Strip fn_ prefix, capitalize words */
function formatFunctionName(name: string): string {
  return name.replace(/^fn_/, '').split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/** Strip tool_ prefix and _chat suffix, capitalize words */
function formatToolName(name: string): string {
  let clean = name.replace(/^tool_/, '').replace(/_chat$/, '');
  return clean.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

export default function DeveloperClient({ userRole }: { userRole?: string }) {
  const isAdmin = userRole === 'admin';
  const [extensions, setExtensions] = useState<Extension[]>([]);
  const [stats, setStats] = useState<Record<string, ExtensionStats>>({});
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch('/api/me/extensions');
      if (!res.ok) throw new Error();
      const data = await res.json();
      const exts: Extension[] = (data?.extensions || []).filter((e: any) => e.enabled !== false && (isAdmin || e.is_owner));
      setExtensions(exts);

      const statsMap: Record<string, ExtensionStats> = {};
      await Promise.all(exts.map(async (ext) => {
        try {
          const r = await fetch(`/api/actions/stats/extension/${encodeURIComponent(ext.app_id)}`);
          if (!r.ok) return;
          statsMap[ext.app_id] = await r.json();
        } catch {}
      }));
      setStats(statsMap);
    } catch {
      setExtensions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // SSE: refresh on new hub actions
  useEvent('hub', useCallback(() => {
    fetchData();
  }, [fetchData]));

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 bg-zinc-800 rounded animate-pulse" />
        <div className="h-4 w-32 bg-zinc-800/50 rounded animate-pulse" />
        <div className="space-y-4 mt-4">
          {[1, 2].map(i => (
            <div key={i} className="bg-zinc-800/30 border border-zinc-700/50 rounded-xl p-5 space-y-4 animate-pulse">
              <div className="h-5 w-32 bg-zinc-700/50 rounded" />
              <div className="grid grid-cols-3 md:grid-cols-7 gap-4">
                {[1, 2, 3, 4, 5, 6, 7].map(j => (
                  <div key={j} className="space-y-1">
                    <div className="h-2.5 w-12 bg-zinc-700/30 rounded" />
                    <div className="h-4 w-8 bg-zinc-700/50 rounded" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (extensions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <svg className="w-12 h-12 text-subtle mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
        </svg>
        <p className="text-sm text-zinc-400 mb-1">You don&apos;t have any extensions yet.</p>
        <p className="text-xs text-zinc-600">Create one with <code className="px-1.5 py-0.5 bg-zinc-800 rounded text-blue-400 font-mono text-[11px]">imperal init</code></p>
      </div>
    );
  }

  return (
    <>
      <div className="mb-4">
        <h1 className="text-lg font-semibold text-zinc-100">Developer Dashboard</h1>
        <p className="text-xs text-zinc-500 mt-1">{extensions.length} extension{extensions.length !== 1 ? 's' : ''}</p>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto space-y-4">
        {extensions.map(ext => {
          const s = stats[ext.app_id] || {};
          const totalActions = s.total_actions ?? s.actions_this_month ?? 0;
          const userCount = s.users ?? 0;
          const revenue = s.revenue ?? s.revenue_this_month ?? 0;

          // Determine top actions from by_function or legacy top_actions
          const topActions = s.by_function
            ? s.by_function.map(a => ({
                name: formatFunctionName(a.tool_name),
                count: a.total,
                avgTime: a.avg_duration_ms != null ? `${(a.avg_duration_ms / 1000).toFixed(1)}s` : '-',
              }))
            : s.top_actions
              ? s.top_actions.map(a => ({
                  name: formatToolName(a.name),
                  count: a.count,
                  avgTime: '-',
                }))
              : [];

          return (
            <div
              key={ext.app_id}
              className="bg-zinc-800/30 border border-zinc-700/50 rounded-xl p-5"
            >
              {/* Header */}
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-medium text-zinc-100">{ext.name || appName(ext.app_id)}</h2>
                  <div className="flex items-center gap-2 mt-0.5">
                    {ext.version && <span className="text-[10px] text-zinc-500 font-mono">{ext.version}</span>}
                    {ext.author && (
                      <>
                        <span className="text-subtle">|</span>
                        <span className="text-[10px] text-zinc-500">{ext.author}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Stats grid */}
              <div className="grid grid-cols-3 md:grid-cols-7 gap-4 mb-4">
                <StatCell label="Actions" value={totalActions.toLocaleString()} />
                <StatCell label="Users" value={userCount.toLocaleString()} />
                <StatCell label="Success rate" value={s.success_rate != null ? `${s.success_rate.toFixed(1)}%` : '-'} />
                <StatCell label="Avg duration" value={s.avg_duration_ms != null ? `${(s.avg_duration_ms / 1000).toFixed(1)}s` : '-'} />
                <StatCell label="Revenue" value={revenue != null ? `$${revenue.toFixed(2)}` : '$0.00'} />
                <StatCell label="Action price" value={s.action_price != null && s.action_price > 0 ? `${s.action_price.toFixed(4)}` : 'FREE'} />
                <StatCell label="LLM calls" value={(s.llm_calls ?? 0).toLocaleString()} />
              </div>

              {/* Top actions -- TABLE layout */}
              {topActions.length > 0 && (
                <div>
                  <h3 className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium mb-2">Top actions</h3>
                  <div className="border border-zinc-700/50 rounded-lg overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-zinc-800/50">
                          <th className="text-left px-3 py-1.5 text-[10px] font-medium text-zinc-500 uppercase tracking-wider">Function</th>
                          <th className="text-right px-3 py-1.5 text-[10px] font-medium text-zinc-500 uppercase tracking-wider w-20">Count</th>
                          <th className="text-right px-3 py-1.5 text-[10px] font-medium text-zinc-500 uppercase tracking-wider w-24">Avg Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topActions.map((a, i) => (
                          <tr key={a.name} className={`${i % 2 === 0 ? 'bg-zinc-800/20' : ''} hover:bg-zinc-800/40 transition-colors`}>
                            <td className="px-3 py-1.5 text-zinc-300">{a.name}</td>
                            <td className="px-3 py-1.5 text-zinc-400 text-right tabular-nums">{a.count.toLocaleString()}</td>
                            <td className="px-3 py-1.5 text-zinc-500 text-right tabular-nums">{a.avgTime}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] text-zinc-600 uppercase tracking-wider">{label}</div>
      <div className="text-sm font-medium text-zinc-200 tabular-nums mt-0.5">{value}</div>
    </div>
  );
}
