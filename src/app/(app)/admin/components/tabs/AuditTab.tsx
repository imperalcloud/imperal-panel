'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useEvent } from '@/lib/use-events';
import CardList, { type FilterOption } from '@/components/ui/CardList';
import LoadingSkeleton from '@/components/ui/LoadingSkeleton';

interface AuditEntry {
  id: string;
  timestamp: string;
  created_at?: string;
  actor: string;
  action: string;
  target_type?: string;
  target_id?: string;
  details?: string;
  source?: string;
  before_state?: any;
  after_state?: any;
  ip_address?: string;
}

const ACTION_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  create:   { bg: 'bg-green-900/50',  text: 'text-green-300',  border: 'border-green-800' },
  update:   { bg: 'bg-yellow-900/50', text: 'text-yellow-300', border: 'border-yellow-800' },
  delete:   { bg: 'bg-red-900/50',    text: 'text-red-300',    border: 'border-red-800' },
  login:    { bg: 'bg-purple-900/50', text: 'text-purple-300', border: 'border-purple-800' },
  denied:   { bg: 'bg-red-900/50',    text: 'text-red-300',    border: 'border-red-800' },
  suspend:  { bg: 'bg-orange-900/50', text: 'text-orange-300', border: 'border-orange-800' },
  activate: { bg: 'bg-teal-900/50',   text: 'text-teal-300',   border: 'border-teal-800' },
};

const SOURCE_COLORS: Record<string, string> = {
  api:        'bg-blue-900/40 text-blue-300 border-blue-800/50',
  chat:       'bg-purple-900/40 text-purple-300 border-purple-800/50',
  kernel:     'bg-orange-900/40 text-orange-300 border-orange-800/50',
  automation: 'bg-cyan-900/40 text-cyan-300 border-cyan-800/50',
};

const PRESETS = [
  { label: '1h', hours: 1 },
  { label: '24h', hours: 24 },
  { label: '7d', hours: 168 },
  { label: '30d', hours: 720 },
];

interface Props {
  refreshKey?: number;
  onRefresh: () => void;
}

export default function AuditTab({ onRefresh, refreshKey }: Props) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [sseRefresh, setSseRefresh] = useState(0);

  // SSE: live refresh on audit changes
  useEvent('audit', useCallback(() => {
    setSseRefresh(n => n + 1);
  }, []));

  const [preset, setPreset] = useState(24);

  useEffect(() => {
    setLoading(true);
    const since = new Date(Date.now() - preset * 3600000).toISOString();
    fetch(`/api/admin/audit?since=${encodeURIComponent(since)}&limit=200`)
      .then(r => r.json())
      .then(d => { if (d) setEntries(Array.isArray(d) ? d : d.entries || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [preset]);

  // Build filter options from data
  const filterOptions = useMemo<FilterOption[]>(() => {
    const actions = [...new Set(entries.map(e => e.action))].sort();
    const sources = [...new Set(entries.map(e => e.source).filter(Boolean))].sort();
    const targetTypes = [...new Set(entries.map(e => e.target_type).filter(Boolean))].sort();

    const opts: FilterOption[] = [
      {
        key: 'action',
        label: 'All Actions',
        values: actions.map(a => ({ value: a, label: a })),
      },
    ];
    if (sources.length > 0) {
      opts.push({
        key: 'source',
        label: 'All Sources',
        values: sources.map(s => ({ value: s!, label: s! })),
      });
    }
    if (targetTypes.length > 0) {
      opts.push({
        key: 'target_type',
        label: 'All Targets',
        values: targetTypes.map(t => ({ value: t!, label: t! })),
      });
    }
    return opts;
  }, [entries]);

  if (loading) return <LoadingSkeleton lines={8} />;

  return (
    <div className="flex flex-col h-full">
      {/* Time range presets */}
      <div className="flex items-center gap-2 mb-3">
        <div className="flex rounded-lg border border-zinc-700 overflow-hidden">
          {PRESETS.map(p => (
            <button
              key={p.label}
              onClick={() => setPreset(p.hours)}
              className={`px-2.5 py-1 text-xs transition-colors ${
                preset === p.hours ? 'bg-zinc-700 text-body' : 'bg-zinc-800 text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-zinc-600 ml-auto">{entries.length} events</span>
      </div>

      {/* CardList */}
      <CardList<AuditEntry>
        items={entries}
        getId={(e) => e.id}
        emptyMessage="No log events in selected period"
        searchFn={(item, query) => {
          const q = query.toLowerCase();
          return (
            (item.actor || '').toLowerCase().includes(q) ||
            (item.action || '').toLowerCase().includes(q) ||
            (item.target_type || '').toLowerCase().includes(q) ||
            (item.target_id || '').toLowerCase().includes(q) ||
            (item.details || '').toLowerCase().includes(q)
          );
        }}
        filterOptions={filterOptions}
        filterFn={(item, filters) => {
          if (filters.action && item.action !== filters.action) return false;
          if (filters.source && item.source !== filters.source) return false;
          if (filters.target_type && item.target_type !== filters.target_type) return false;
          return true;
        }}
        renderCollapsed={(entry) => {
          const actionStyle = ACTION_COLORS[entry.action] || { bg: 'bg-zinc-800', text: 'text-zinc-400', border: 'border-zinc-700' };
          const target = entry.target_type && entry.target_id
            ? `${entry.target_type}:${entry.target_id}`
            : entry.target_id || '';

          return (
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] text-zinc-500 flex-shrink-0 w-14 text-right tabular-nums">
                {formatRelative(entry.timestamp || entry.created_at || '')}
              </span>
              <span className="text-xs text-zinc-300 truncate max-w-[120px]" title={entry.actor || 'system'}>
                {entry.actor || 'system'}
              </span>
              <span className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium flex-shrink-0 ${actionStyle.bg} ${actionStyle.text} ${actionStyle.border}`}>
                {entry.action}
              </span>
              {target && (
                <span className="text-[11px] text-zinc-500 truncate" title={target}>
                  {target}
                </span>
              )}
            </div>
          );
        }}
        renderExpanded={(entry) => {
          const actionStyle = ACTION_COLORS[entry.action] || { bg: 'bg-zinc-800', text: 'text-zinc-400', border: 'border-zinc-700' };
          const sourceStyle = SOURCE_COLORS[entry.source || ''] || 'bg-zinc-800 text-zinc-400 border-zinc-700';
          const hasChanges = entry.before_state || entry.after_state;

          return (
            <div className="pt-3 space-y-3 text-xs">
              {/* Full timestamp */}
              <div className="flex items-center gap-2">
                <span className="text-zinc-500 w-16">Time</span>
                <span className="text-zinc-300">{new Date(entry.timestamp || entry.created_at || '').toLocaleString()}</span>
              </div>

              {/* Actor */}
              <div className="flex items-center gap-2">
                <span className="text-zinc-500 w-16">Actor</span>
                <span className="text-zinc-200 font-mono text-[11px]">{entry.actor || 'system'}</span>
              </div>

              {/* Action */}
              <div className="flex items-center gap-2">
                <span className="text-zinc-500 w-16">Action</span>
                <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${actionStyle.bg} ${actionStyle.text} ${actionStyle.border}`}>
                  {entry.action}
                </span>
              </div>

              {/* Target */}
              {(entry.target_type || entry.target_id) && (
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500 w-16">Target</span>
                  <span className="text-zinc-300 font-mono text-[11px]">
                    {entry.target_type && entry.target_id
                      ? `${entry.target_type} / ${entry.target_id}`
                      : entry.target_id || entry.target_type}
                  </span>
                </div>
              )}

              {/* Source */}
              {entry.source && (
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500 w-16">Source</span>
                  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${sourceStyle}`}>
                    {entry.source}
                  </span>
                </div>
              )}

              {/* Details */}
              {entry.details && (
                <div className="flex items-start gap-2">
                  <span className="text-zinc-500 w-16 flex-shrink-0">Details</span>
                  <span className="text-zinc-400">{entry.details}</span>
                </div>
              )}

              {/* IP address */}
              {entry.ip_address && (
                <div className="flex items-center gap-2">
                  <span className="text-zinc-500 w-16">IP</span>
                  <span className="text-zinc-400 font-mono text-[11px]">{entry.ip_address}</span>
                </div>
              )}

              {/* Before/After diff */}
              {hasChanges && (
                <div className="space-y-2 pt-1">
                  <span className="text-zinc-500 text-[11px] uppercase tracking-wider">Changes</span>
                  <div className="grid grid-cols-2 gap-2">
                    {entry.before_state && (
                      <div>
                        <p className="text-[10px] text-red-400/70 mb-1 uppercase tracking-wider">Before</p>
                        <pre className="text-[11px] text-red-300/80 bg-red-950/20 border border-red-900/30 rounded-lg p-2 overflow-x-auto max-h-36 whitespace-pre-wrap">
                          {JSON.stringify(entry.before_state, null, 2)}
                        </pre>
                      </div>
                    )}
                    {entry.after_state && (
                      <div>
                        <p className="text-[10px] text-green-400/70 mb-1 uppercase tracking-wider">After</p>
                        <pre className="text-[11px] text-green-300/80 bg-green-950/20 border border-green-900/30 rounded-lg p-2 overflow-x-auto max-h-36 whitespace-pre-wrap">
                          {JSON.stringify(entry.after_state, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        }}
      />
    </div>
  );
}

function formatRelative(dateStr: string): string {
  if (!dateStr) return '-';
  const now = Date.now();
  const then = new Date(dateStr).getTime();
  if (isNaN(then)) return '-';
  const diff = now - then;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}
