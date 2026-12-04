'use client';
import { useState, useEffect, useCallback } from 'react';
import type { AdminSection } from '../AdminClient';
import Badge from '@/components/ui/Badge';
import MetricCard from '@/components/ui/MetricCard';
import ScopeBuilder from '@/components/ui/ScopeBuilder';
import SlideOver from '@/components/ui/SlideOver';
import Modal from '@/components/ui/Modal';
import LoadingSkeleton from '@/components/ui/LoadingSkeleton';
import { useToast } from '@/components/ui/Toast';
import SettingsModal from '../extensions/SettingsModal';
import AdminRBACWidget from './AdminRBACWidget';
import LLMConfigTab from './LLMConfigTab';

interface Props {
  section: AdminSection;
  refreshKey: number;
  onRefresh: () => void;
}

export default function AdminRightPanel({ section, refreshKey, onRefresh }: Props) {
  return (
    <div className="w-[420px] bg-app border-l border-gray-800/50 flex flex-col flex-shrink-0 overflow-hidden">
      <div className="h-12 border-b border-gray-800 flex items-center px-4 flex-shrink-0">
        <span className="text-sm font-medium text-gray-400 capitalize">{section === 'llm' ? 'LLM Config' : section}</span>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
        {section === 'dashboard' && <DashboardWidgets refreshKey={refreshKey} />}
        {section === 'management' && <AdminRBACWidget />}
        {section === 'system' && <SettingsWidget />}
        {section === 'llm' && <LLMConfigTab />}
      </div>
    </div>
  );
}

// -- Dashboard --------------------------------------------------------

function formatTokens(n?: number): string {
  if (n == null) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatLatency(ms?: number): string {
  if (ms == null) return '—';
  return `${(ms / 1000).toFixed(2)}s`;
}

function DashboardWidgets({ refreshKey }: { refreshKey: number }) {
  const [metrics, setMetrics] = useState<any>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/admin/users').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/admin/roles').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/admin/extensions').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/admin/llm/usage').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/actions/stats?scope=platform').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/actions/stats?scope=platform').then(r => r.ok ? r.json() : null).catch(() => null),
    ]).then(([users, roles, exts, llm, actions]) => {
      // Never reset to 0 on Gateway failure, keep last known values
      if (!users && !roles && !exts) return;
      const u = users ? (Array.isArray(users) ? users : users?.items || []) : null;
      const r = roles ? (Array.isArray(roles) ? roles : []) : null;
      const e = exts ? (Array.isArray(exts) ? exts : exts.apps || []) : null;
      setMetrics((prev: any) => ({
        users: u ? u.length : prev?.users ?? 0,
        active: u ? u.filter((x: any) => x.is_active).length : prev?.active ?? 0,
        roles: r ? r.length : prev?.roles ?? 0,
        extensions: e ? e.length : prev?.extensions ?? 0,
        llm: llm || prev?.llm || null,
        actions: actions || prev?.actions || null,
      }));
    });
  }, [refreshKey]);

  if (!metrics) return <LoadingSkeleton lines={4} />;

  const llm = metrics.llm;
  const actions = metrics.actions;

  const successRate = actions && (actions.used || actions.total_actions) > 0
    ? Math.round((actions.completed / (actions.used || actions.total_actions)) * 100)
    : null;

  return (
    <div className="space-y-3">
      {/* Core stats */}
      <div className="grid grid-cols-2 gap-3">
        <MetricCard label="Users" value={metrics.users} />
        <MetricCard label="Active" value={metrics.active} />
        <MetricCard label="Roles" value={metrics.roles} />
        <MetricCard label="Extensions" value={metrics.extensions} />
      </div>

      {/* Actions This Month */}
      {actions && (
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-3">Platform Actions This Month</p>
          <div className="grid grid-cols-2 gap-3">
            <MetricCard label="Total Actions" value={actions.used ?? actions.total_actions ?? '—'} />
            <MetricCard label="Completed" value={actions.completed ?? '—'} />
            <MetricCard label="Failed" value={actions.failed ?? '—'} />
            <MetricCard
              label="Success Rate"
              value={successRate != null ? `${successRate}%` : '—'}
              trend={successRate != null ? (successRate >= 90 ? 'healthy' : successRate >= 70 ? 'degraded' : 'critical') : undefined}
              trendUp={successRate != null ? successRate >= 90 : undefined}
            />
          </div>
        </div>
      )}

      {/* LLM Usage Today */}
      {llm && (
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-3">Platform LLM Usage Today</p>
          <div className="grid grid-cols-3 gap-2">
            <div className="bg-gray-800/60 rounded-lg p-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-wide mb-1">Calls</p>
              <p className="text-lg font-bold text-body">{llm.total_calls ?? '—'}</p>
            </div>
            <div className="bg-gray-800/60 rounded-lg p-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-wide mb-1">Tokens In</p>
              <p className="text-lg font-bold text-body">{formatTokens(llm.total_tokens_in)}</p>
            </div>
            <div className="bg-gray-800/60 rounded-lg p-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-wide mb-1">Tokens Out</p>
              <p className="text-lg font-bold text-body">{formatTokens(llm.total_tokens_out)}</p>
            </div>
            <div className="bg-gray-800/60 rounded-lg p-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-wide mb-1">Avg Latency</p>
              <p className="text-lg font-bold text-body">{formatLatency(llm.avg_latency_ms)}</p>
            </div>
            <div className="bg-gray-800/60 rounded-lg p-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-wide mb-1">BYOLLM</p>
              <p className="text-lg font-bold text-body">{llm.byollm_users ?? '—'}</p>
            </div>
            <div className="bg-gray-800/60 rounded-lg p-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-wide mb-1">Failover</p>
              <p className={`text-lg font-bold ${(llm.failover_events ?? 0) > 0 ? 'text-yellow-400' : 'text-body'}`}>
                {llm.failover_events ?? '—'}
              </p>
            </div>
          </div>
        </div>
      )}



      

      {/* Platform LLM Usage This Month */}
      {actions && (actions.llm_total_calls > 0 || actions.llm_total_tokens > 0) && (
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-3">Platform LLM Usage This Month</p>
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-gray-800/60 rounded-lg p-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-wide mb-1">LLM Calls</p>
              <p className="text-lg font-bold text-body tabular-nums">{(actions.llm_total_calls ?? 0).toLocaleString()}</p>
            </div>
            <div className="bg-gray-800/60 rounded-lg p-3 text-center">
              <p className="text-[10px] text-gray-500 uppercase tracking-wide mb-1">Tokens Used</p>
              <p className="text-lg font-bold text-body tabular-nums">{formatTokens(actions.llm_total_tokens ?? 0)}</p>
            </div>
          </div>
          {(actions.llm_by_model || []).length > 0 && (
            <div className="mt-2 space-y-1">
              {(actions.llm_by_model || []).slice(0, 4).map((m: any, i: number) => (
                <div key={i} className="flex items-center justify-between text-[10px]">
                  <span className="text-gray-400 truncate">{m.model}</span>
                  <span className="text-gray-300 tabular-nums ml-2">{m.calls} calls</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Platform Status, always at bottom */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
        <p className="text-xs text-gray-500 uppercase tracking-wide mb-3">Platform</p>
        <div className="flex items-center justify-between mb-3">
          <p className="text-sm text-gray-300">Imperal Cloud ICNLI OS</p>
          <p className="text-xs text-green-400">All systems operational</p>
        </div>
        {llm && (
          <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-gray-800">
            <div className="bg-gray-800/40 rounded-md p-2">
              <p className="text-[10px] text-gray-500">LLM Calls Today</p>
              <p className="text-sm font-bold text-body tabular-nums">{llm.total_calls ?? 0}</p>
            </div>
            <div className="bg-gray-800/40 rounded-md p-2">
              <p className="text-[10px] text-gray-500">Tokens Today</p>
              <p className="text-sm font-bold text-body tabular-nums">{formatTokens((llm.total_tokens_in ?? 0) + (llm.total_tokens_out ?? 0))}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// -- Settings ---------------------------------------------------------

interface ContextField {
  key: string;
  label: string;
  defaultValue: number;
  min: number;
  max: number;
  description: string;
}

const CONTEXT_FIELDS: ContextField[] = [
  { key: 'quality_ceiling_tokens', label: 'Quality Ceiling (tokens)', defaultValue: 50000, min: 5000, max: 500000, description: 'Warning threshold for total context size' },
  { key: 'default_context_window', label: 'Default History Window', defaultValue: 20, min: 5, max: 200, description: 'Messages in LLM context' },
  { key: 'default_max_tool_rounds', label: 'Default Max Tool Rounds', defaultValue: 10, min: 1, max: 50, description: 'LLM rounds per message' },
  { key: 'default_max_result_tokens', label: 'Default Max Result Size', defaultValue: 3000, min: 500, max: 50000, description: 'Token limit per tool result' },
  { key: 'default_keep_recent', label: 'Keep Recent Verbatim', defaultValue: 6, min: 1, max: 50, description: 'Recent messages shown in full' },
  { key: 'list_truncate_items', label: 'List Truncate (items)', defaultValue: 10, min: 1, max: 100, description: 'Max items in truncated lists' },
  { key: 'string_truncate_chars', label: 'String Truncate (chars)', defaultValue: 1500, min: 100, max: 50000, description: 'Max chars for truncated text fields' },
  { key: 'max_history_stored', label: 'Max Messages Stored', defaultValue: 40, min: 10, max: 200, description: 'Total messages kept in Redis' },
  { key: 'history_ttl_days', label: 'History TTL (days)', defaultValue: 7, min: 1, max: 90, description: 'Days before history expires' },
];

function SettingsWidget() {
  return (
    <div className="space-y-3">
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
        <p className="text-sm text-body font-medium mb-2">Platform</p>
        <p className="text-xs text-gray-500">Imperal Cloud ICNLI OS v1.0</p>
      </div>
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
        <p className="text-sm text-body font-medium mb-2">Auth Gateway</p>
        <p className="text-xs text-gray-500">auth.imperal.io</p>
        <p className="text-xs text-green-400 mt-1">Operational</p>
      </div>
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
        <p className="text-sm text-body font-medium mb-2">Registry</p>
        <p className="text-xs text-gray-500">Registry service</p>
        <p className="text-xs text-green-400 mt-1">Operational</p>
      </div>
      <PlatformContextDefaults />
    </div>
  );
}

function PlatformContextDefaults() {
  const { toast } = useToast();
  const [values, setValues] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    fetch('/api/admin/platform-config')
      .then(r => {
        if (!r.ok) throw new Error('Failed to load');
        return r.json();
      })
      .then(data => {
        const merged: Record<string, number> = {};
        for (const f of CONTEXT_FIELDS) {
          merged[f.key] = typeof data[f.key] === 'number' ? data[f.key] : f.defaultValue;
        }
        setValues(merged);
      })
      .catch(() => {
        // Use defaults on error
        const defaults: Record<string, number> = {};
        for (const f of CONTEXT_FIELDS) defaults[f.key] = f.defaultValue;
        setValues(defaults);
      })
      .finally(() => setLoading(false));
  }, []);

  const updateField = (key: string, val: number) => {
    setValues(prev => ({ ...prev, [key]: val }));
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/platform-config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast(err.error || 'Failed to save', 'error');
      } else {
        toast('Context defaults saved');
        setDirty(false);
      }
    } catch {
      toast('Network error', 'error');
    }
    setSaving(false);
  };

  const resetDefaults = () => {
    const defaults: Record<string, number> = {};
    for (const f of CONTEXT_FIELDS) defaults[f.key] = f.defaultValue;
    setValues(defaults);
    setDirty(true);
  };

  if (loading) return <LoadingSkeleton lines={6} />;

  return (
    <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-sm text-body font-medium">Context Defaults</p>
          <p className="text-[10px] text-zinc-500 mt-0.5">Platform-wide context window settings</p>
        </div>
        <button
          onClick={resetDefaults}
          className="text-[10px] text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          Reset defaults
        </button>
      </div>
      <div className="space-y-3">
        {CONTEXT_FIELDS.map(f => (
          <div key={f.key}>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-zinc-400">{f.label}</label>
              <span className="text-[10px] text-zinc-600">{f.description}</span>
            </div>
            <input
 type="number"
 min={f.min}
 max={f.max}
 value={values[f.key] ?? f.defaultValue}
 onChange={e => updateField(f.key, Number(e.target.value))}
 className="field-chrome w-full px-3 py-1.5 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
 />
          </div>
        ))}
      </div>
      <button
        onClick={save}
        disabled={saving || !dirty}
        className="w-full mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-medium transition-colors"
      >
        {saving ? 'Saving...' : 'Save Context Defaults'}
      </button>
    </div>
  );
}
