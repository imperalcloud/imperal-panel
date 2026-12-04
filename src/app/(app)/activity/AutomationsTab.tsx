'use client';

import { useState, useEffect, useCallback } from 'react';
import { useEvent } from '@/lib/use-events';
import type { AutomationRule } from './types';

export default function AutomationsTab() {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [filterType, setFilterType] = useState<string>('');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const toggleRuleStatus = async (ruleId: number, newStatus: string) => {
    try {
      const res = await fetch(`/api/automations/all?id=${ruleId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setRules(prev => prev.map(r => r.id === ruleId ? { ...r, status: newStatus as any } : r));
      }
    } catch {}
  };

  useEffect(() => {
    setLoading(true);
    fetch('/api/automations/all')
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(data => setRules(Array.isArray(data) ? data : []))
      .catch(() => setRules([]))
      .finally(() => setLoading(false));
  }, []);

  // SSE: refresh on automation events
  useEvent('automation', useCallback(() => {
    fetch('/api/automations/all')
      .then(r => { if (!r.ok) throw new Error(); return r.json(); })
      .then(data => setRules(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []));

  const filtered = rules.filter(r => {
    if (filterStatus && r.status !== filterStatus) return false;
    const eventType = r.trigger_filter?.event_type || r.event_type || '';
    if (filterType === 'scheduled' && eventType !== 'system.scheduled') return false;
    if (filterType === 'event' && eventType === 'system.scheduled') return false;
    if (search) {
      const q = search.toLowerCase();
      if (!r.prompt?.toLowerCase().includes(q) && !r.user_id?.toLowerCase().includes(q) && !r.user_email?.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const statusCounts = {
    active: rules.filter(r => r.status === 'active').length,
    paused: rules.filter(r => r.status === 'paused').length,
    disabled: rules.filter(r => r.status === 'disabled').length,
  };

  return (
    <>
      {/* Summary */}
      <div className="flex items-center gap-4 mb-4 text-xs text-zinc-500">
        <span>{rules.length} total rules</span>
        <span className="text-green-400">{statusCounts.active} active</span>
        {statusCounts.paused > 0 && <span className="text-yellow-400">{statusCounts.paused} paused</span>}
        {statusCounts.disabled > 0 && <span className="text-zinc-600">{statusCounts.disabled} disabled</span>}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <div className="flex items-center gap-1 bg-zinc-800/50 rounded-lg p-0.5">
          {['active', 'paused', 'disabled'].map(s => (
            <button
              key={s}
              onClick={() => setFilterStatus(filterStatus === s ? '' : s)}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors capitalize ${
                filterStatus === s ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-zinc-800/50 rounded-lg p-0.5">
          <button
            onClick={() => setFilterType(filterType === 'scheduled' ? '' : 'scheduled')}
            className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
              filterType === 'scheduled' ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Cron
          </button>
          <button
            onClick={() => setFilterType(filterType === 'event' ? '' : 'event')}
            className={`px-2.5 py-1 text-xs rounded-md transition-colors ${
              filterType === 'event' ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Event
          </button>
        </div>

        <input
 type="text"
 placeholder="Search rules..."
 value={search}
 onChange={e => setSearch(e.target.value)}
 className="field-chrome px-2.5 py-1 text-xs border rounded-lg text-body focus:outline-none focus:border-blue-500/50 w-52"
 />
      </div>

      {/* Rules list */}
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

        {!loading && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-zinc-600">
            <svg className="w-8 h-8 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            <span className="text-sm">No AI Cloud Agents found</span>
          </div>
        )}

        {!loading && filtered.map(rule => {
          const eventType = rule.trigger_filter?.event_type || rule.event_type || '';
          const schedule = rule.trigger_filter?.schedule || '';
          const isCron = eventType === 'system.scheduled';

          return (
            <div key={rule.id} className="border-b border-zinc-800/50 last:border-b-0">
              <div
                className="flex items-center gap-3 px-4 py-2.5 hover:bg-zinc-800/30 transition-colors cursor-pointer"
                onClick={() => setExpandedId(expandedId === rule.id ? null : rule.id)}
              >
                {/* Status dot */}
                <div className="shrink-0">
                  <div className={`w-2.5 h-2.5 rounded-full ${
                    rule.status === 'active' ? 'bg-green-400' :
                    rule.status === 'paused' ? 'bg-yellow-400' : 'bg-zinc-600'
                  }`} />
                </div>

                {/* Status label */}
                <span className={`shrink-0 text-[10px] w-12 ${
                  rule.status === 'active' ? 'text-green-400' :
                  rule.status === 'paused' ? 'text-yellow-400' : 'text-zinc-600'
                }`}>
                  {rule.status}
                </span>

                {/* Rule ID */}
                <span className="shrink-0 text-[10px] font-mono text-zinc-500 w-10">
                  #{rule.id}
                </span>

                {/* Type badge */}
                <span className={`shrink-0 px-1.5 py-0.5 text-[10px] rounded ${
                  isCron ? 'bg-purple-500/20 text-purple-300' : 'bg-blue-500/20 text-blue-300'
                }`}>
                  {isCron ? 'cron' : 'event'}
                </span>

                {/* Prompt */}
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-zinc-300 truncate">{rule.prompt || '(no prompt)'}</p>
                  <p className="text-[10px] text-zinc-600 truncate mt-0.5">
                    {rule.user_email || rule.user_id}
                    {schedule ? ` | ${schedule}` : ''}
                    {!isCron && eventType ? ` | ${eventType}` : ''}
                  </p>
                </div>

                {/* Trigger count */}
                <span className="shrink-0 text-[10px] text-zinc-500 tabular-nums w-16 text-right">
                  {rule.trigger_count ?? 0} runs
                </span>

                {/* Last triggered */}
                <span className="shrink-0 text-[10px] text-zinc-600 w-28 text-right">
                  {rule.last_triggered_local || rule.last_triggered_at
                    ? new Date(rule.last_triggered_local || rule.last_triggered_at!).toLocaleString(undefined, {
                        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                      })
                    : 'never'}
                </span>
              </div>

              {/* Expanded details */}
              {expandedId === rule.id && (
                <div className="px-4 pb-3 pt-1 bg-zinc-800/20 border-t border-zinc-800/30">
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11px]">
                    <div className="col-span-2">
                      <span className="text-zinc-600">prompt:</span>{' '}
                      <span className="text-zinc-300">{rule.prompt}</span>
                    </div>
                    <div>
                      <span className="text-zinc-600">owner:</span>{' '}
                      <span className="text-zinc-300">{rule.user_email || rule.user_id}</span>
                      {rule.user_email && rule.user_email !== rule.user_id && (
                        <span className="text-zinc-600 font-mono ml-1.5 text-[10px]">({rule.user_id})</span>
                      )}
                    </div>
                    <div>
                      <span className="text-zinc-600">status:</span>{' '}
                      <span className={`${
                        rule.status === 'active' ? 'text-green-400' :
                        rule.status === 'paused' ? 'text-yellow-400' : 'text-zinc-500'
                      }`}>{rule.status}</span>
                    </div>
                    {isCron && schedule && (
                      <div>
                        <span className="text-zinc-600">schedule:</span>{' '}
                        <span className="text-zinc-300 font-mono">{schedule}</span>
                      </div>
                    )}
                    {!isCron && eventType && (
                      <div>
                        <span className="text-zinc-600">event:</span>{' '}
                        <span className="text-zinc-300">{eventType}</span>
                      </div>
                    )}
                    {rule.business_hours_only && (
                      <div>
                        <span className="text-zinc-600">hours:</span>{' '}
                        <span className="text-zinc-300">business only (9-17)</span>
                      </div>
                    )}
                    <div>
                      <span className="text-zinc-600">triggers:</span>{' '}
                      <span className="text-zinc-300 tabular-nums">{rule.trigger_count ?? 0}</span>
                    </div>
                    {rule.created_at && (
                      <div>
                        <span className="text-zinc-600">created:</span>{' '}
                        <span className="text-zinc-300">{new Date(rule.created_at).toLocaleDateString()}</span>
                      </div>
                    )}
                    <div>
                      <span className="text-zinc-600">max runtime:</span>{' '}
                      <span className="text-zinc-300">{
                        rule.trigger_filter?.max_execution_hours
                          ? `${rule.trigger_filter.max_execution_hours}h`
                          : '168h (default)'
                      }</span>
                    </div>
                    {/* Admin toggle */}
                    <div className="col-span-2 flex items-center gap-3 pt-2 mt-2 border-t border-zinc-800/30">
                      <div
                        onClick={(e) => { e.stopPropagation(); toggleRuleStatus(rule.id, rule.status === 'active' ? 'paused' : 'active'); }}
                        className={`w-9 h-5 rounded-full cursor-pointer transition-colors relative ${
                          rule.status === 'active' ? 'bg-green-600' : 'bg-zinc-700'
                        }`}>
                        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                          rule.status === 'active' ? 'translate-x-4' : 'translate-x-0.5'
                        }`} />
                      </div>
                      <span className="text-xs text-zinc-400">
                        {rule.status === 'active' ? 'Active, click to pause' : 'Paused, click to activate'}
                      </span>
                    </div>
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
