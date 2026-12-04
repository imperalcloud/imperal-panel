'use client';
import { useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import LLMSection from '../components/LLMSection';

interface Settings {
  general: any;
  models: any;
  persona: any;
  skeleton: any;
  alerts: any;
  router: any;
  session: any;
  tools: any;
  keys: any;
  monitoring: any;
}

export default function SettingsClient({ appId, initialSettings }: { appId: string; initialSettings: Settings }) {
  const [settings, setSettings] = useState<Settings>(initialSettings);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [activeTab, setActiveTab] = useState('general');

  const save = useCallback(async (section: string, data: any) => {
    setSaving(true);
    setSaved('');
    try {
      const res = await fetch(`/api/admin/extensions/${appId}/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [section]: data }),
      });
      if (res.ok) {
        setSaved(section);
        setTimeout(() => setSaved(''), 2000);
        const fresh = await fetch(`/api/admin/extensions/${appId}/settings`);
        if (fresh.ok) setSettings(await fresh.json());
      }
    } finally { setSaving(false); }
  }, [appId]);

  const tabs = [
    { id: 'general', label: 'Dashboard' },
    { id: 'models', label: 'AI Models' },
    { id: 'persona', label: 'Persona' },
    { id: 'skeleton', label: 'Skeleton' },
    { id: 'alerts', label: 'Alerts' },
    { id: 'router', label: 'Router' },
    { id: 'session', label: 'Session' },
    { id: 'tools', label: 'Tools' },
    { id: 'keys', label: 'API Keys' },
    { id: 'monitoring', label: 'Monitoring' },
  ];

  return (
    <div>
      <div className="mb-6">
        <div className="flex items-center gap-3">
          <Link href="/admin/extensions" className="text-gray-500 hover:text-body text-sm">Extensions</Link>
          <span className="text-subtle">/</span>
          <h1 className="text-xl font-bold">{settings.general?.display_name || appId}</h1>
          <span className={`text-xs px-2 py-0.5 rounded-full border ${
            settings.general?.status === 'active'
              ? 'bg-green-900/30 text-green-400 border-green-800/40'
              : 'bg-yellow-900/30 text-yellow-400 border-yellow-800/40'
          }`}>{settings.general?.status}</span>
        </div>
        <p className="text-xs text-gray-500 mt-1 font-mono">{settings.general?.namespace}</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b border-gray-800 overflow-x-auto">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === t.id
                ? 'border-blue-500 text-body'
                : 'border-transparent text-gray-500 hover:text-gray-300'
            }`}
          >{t.label}</button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="space-y-4">
        {activeTab === 'general' && (
          <DashboardSection
            data={settings.general}
            allSettings={settings}
            appId={appId}
            onSave={(d: any) => save('general', d)}
            saving={saving}
            saved={saved === 'general'}
          />
        )}
        {activeTab === 'models' && (
          <div>
            <ModelsSection data={settings.models} onSave={(d: any) => save('models', d)} saving={saving} saved={saved === 'models'} />
            <LLMSection appId={appId} />
          </div>
        )}
        {activeTab === 'persona' && <PersonaSection data={settings.persona} onSave={(d: any) => save('persona', d)} saving={saving} saved={saved === 'persona'} />}
        {activeTab === 'skeleton' && <SkeletonSection data={settings.skeleton} />}
        {activeTab === 'alerts' && <AlertsSection data={settings.alerts} onSave={(d: any) => save('alerts', d)} saving={saving} saved={saved === 'alerts'} />}
        {activeTab === 'router' && <RouterSection data={settings.router} onSave={(d: any) => save('router', d)} saving={saving} saved={saved === 'router'} />}
        {activeTab === 'session' && <SessionSection data={settings.session} onSave={(d: any) => save('session', d)} saving={saving} saved={saved === 'session'} />}
        {activeTab === 'tools' && <ToolsSection data={settings.tools} />}
        {activeTab === 'keys' && <KeysSection data={settings.keys} appId={appId} />}
        {activeTab === 'monitoring' && <MonitoringSection data={settings.monitoring} />}
      </div>
    </div>
  );
}

/* -- Shared Components --------------------------------------------------- */

function Card({ title, children, onSave, saving, saved }: { title: string; children: React.ReactNode; onSave?: () => void; saving?: boolean; saved?: boolean }) {
  return (
    <div className="bg-gray-900 rounded-xl border border-gray-800 p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-body">{title}</h2>
        {onSave && (
          <button
            onClick={onSave}
            disabled={saving}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              saved
                ? 'bg-green-900/30 text-green-400 border border-green-800/40'
                : 'bg-blue-600 hover:bg-blue-500 text-white'
            } disabled:opacity-50`}
          >{saved ? 'Saved' : saving ? 'Saving...' : 'Save'}</button>
        )}
      </div>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3 last:mb-0">
      <label className="block text-xs text-gray-400 mb-1">{label}</label>
      {children}
    </div>
  );
}

function Input({ value, onChange, type = 'text', ...props }: any) {
  return (
    <input
 type={type}
 value={value}
 onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(type === 'number' ? Number(e.target.value) : e.target.value)}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-body text-sm focus:outline-none focus:border-blue-500"
 {...props}
 />
  );
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select
      value={value}
      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value)}
      className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-body text-sm focus:outline-none focus:border-blue-500"
    >
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <div
        onClick={() => onChange(!checked)}
        className={`w-9 h-5 rounded-full transition-colors relative ${checked ? 'bg-blue-600' : 'bg-gray-700'}`}
      >
        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </div>
      <span className="text-sm text-gray-300">{label}</span>
    </label>
  );
}

/* -- MetricCard ---------------------------------------------------------- */

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-800 rounded-lg border border-gray-700/60 px-4 py-3 flex flex-col gap-1 min-w-0">
      <span className="text-xs text-gray-400 truncate">{label}</span>
      <span className="text-sm font-medium text-body truncate">{value}</span>
    </div>
  );
}

/* -- Section Components -------------------------------------------------- */

function fmtDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function srColor(rate: number): string {
  if (rate >= 95) return 'text-green-400';
  if (rate >= 80) return 'text-yellow-400';
  return 'text-red-400';
}

function DashboardSection({ data, allSettings, appId, onSave, saving, saved }: any) {
  const [name, setName] = useState(data?.display_name || '');
  const [status, setStatus] = useState(data?.status || 'active');
  const [llmOverride, setLlmOverride] = useState<string | null>(null);
  const [llmLoading, setLlmLoading] = useState(true);
  const [stats, setStats] = useState<any>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [llmUsage, setLlmUsage] = useState<any>(null);

  useEffect(() => {
    const fetchLlm = async () => {
      setLlmLoading(true);
      try {
        const res = await fetch('/api/admin/llm/config');
        if (res.ok) {
          const cfg = await res.json();
          // cfg may be an array of overrides or an object with extension-specific keys
          if (Array.isArray(cfg)) {
            const ext = cfg.find((o: any) => o.app_id === appId || o.extension_id === appId);
            setLlmOverride(ext ? (ext.model || ext.primary_model || null) : null);
          } else if (cfg && typeof cfg === 'object') {
            const extCfg = cfg[appId] || cfg.extensions?.[appId];
            setLlmOverride(extCfg ? (extCfg.model || extCfg.primary_model || null) : null);
          } else {
            setLlmOverride(null);
          }
        } else {
          setLlmOverride(null);
        }
      } catch {
        setLlmOverride(null);
      } finally {
        setLlmLoading(false);
      }
    };
    fetchLlm();
  }, [appId]);

  useEffect(() => {
    const fetchStats = async () => {
      setStatsLoading(true);
      try {
        const res = await fetch(`/api/actions/stats/extension/${appId}`);
        if (res.ok) {
          const d = await res.json();
          setStats(d);
        } else {
          setStats(null);
        }
      } catch {
        setStats(null);
      } finally {
        setStatsLoading(false);
      }
    };
    fetchStats();
  }, [appId]);

  useEffect(() => {
    fetch('/api/admin/llm/usage').then(r => r.ok ? r.json() : null).then(d => setLlmUsage(d)).catch(() => {});
  }, []);

  const models = allSettings?.models || {};
  const skeleton = allSettings?.skeleton || {};
  const alerts = allSettings?.alerts || {};
  const router = allSettings?.router || {};
  const session = allSettings?.session || {};
  const tools: any[] = allSettings?.tools || [];

  const primaryModel = models.primary_model || 'default';
  const modelShort = primaryModel.replace('claude-', '').replace('-20251001', '').replace(/-\d{8}$/, '');
  const toolCount = Array.isArray(tools) ? tools.length : 0;
  const skeletonSections = Array.isArray(skeleton.sections) ? skeleton.sections.length : 0;
  const alertsEnabled = alerts.enabled !== false ? 'Enabled' : 'Disabled';

  const llmLabel = llmLoading
    ? 'Loading...'
    : llmOverride
      ? llmOverride
      : `System default${models.primary_model ? ` (${models.primary_model})` : ''}`;

  const topFunctions: any[] = Array.isArray(stats?.by_function)
    ? [...stats.by_function].sort((a, b) => (b.total || 0) - (a.total || 0)).slice(0, 5)
    : [];

  return (
    <div className="space-y-4">
      {/* Edit fields card */}
      <Card title="Extension Dashboard" onSave={() => onSave({ display_name: name, status })} saving={saving} saved={saved}>
        {/* Editable fields */}
        <div className="grid grid-cols-1 gap-3 mb-4">
          <Field label="Display Name"><Input value={name} onChange={setName} /></Field>
          <Field label="Status">
            <Select value={status} onChange={setStatus} options={[
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
            ]} />
          </Field>
        </div>

        {/* Read-only info row */}
        <div className="flex flex-wrap gap-4 text-xs text-gray-500 border-t border-gray-800 pt-3 mb-5">
          <span>App ID: <code className="text-gray-400 font-mono">{data?.app_id}</code></span>
          <span>Namespace: <code className="text-gray-400 font-mono">{data?.namespace}</code></span>
          {data?.created_at && <span>Created: <span className="text-gray-400">{data.created_at}</span></span>}
        </div>

        {/* This Month, live runtime metrics */}
        <div className="bg-gray-800/60 border border-gray-700/50 rounded-lg px-4 py-3 mb-5">
          <p className="text-xs text-gray-400 mb-3">
            This Month
            {stats?.month && <span className="ml-2 text-gray-600 font-mono">{stats.month}</span>}
          </p>

          {statsLoading ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                {[0, 1, 2, 3].map(i => (
                  <div key={i} className="bg-gray-700/40 rounded-lg px-4 py-3 animate-pulse h-14" />
                ))}
              </div>
              <div className="h-4 bg-gray-700/40 rounded animate-pulse w-1/3 mb-2" />
              <div className="space-y-1">
                {[0, 1, 2].map(i => (
                  <div key={i} className="h-7 bg-gray-700/30 rounded animate-pulse" />
                ))}
              </div>
            </div>
          ) : stats === null || (stats?.total_actions === 0) ? (
            <p className="text-xs text-gray-500 py-2">
              {stats === null ? 'No data available' : 'No actions this month'}
            </p>
          ) : (
            <>
              {/* 4 summary cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                <div className="bg-gray-800 rounded-lg border border-gray-700/60 px-4 py-3 flex flex-col gap-1">
                  <span className="text-xs text-gray-400">Actions</span>
                  <span className="text-sm font-medium text-body">{stats.total_actions ?? 0}</span>
                </div>
                <div className="bg-gray-800 rounded-lg border border-gray-700/60 px-4 py-3 flex flex-col gap-1">
                  <span className="text-xs text-gray-400">Users</span>
                  <span className="text-sm font-medium text-body">{stats.users ?? 0}</span>
                </div>
                <div className="bg-gray-800 rounded-lg border border-gray-700/60 px-4 py-3 flex flex-col gap-1">
                  <span className="text-xs text-gray-400">Success Rate</span>
                  <span className={`text-sm font-medium ${srColor(stats.success_rate ?? 0)}`}>
                    {typeof stats.success_rate === 'number' ? `${stats.success_rate.toFixed(1)}%` : '—'}
                  </span>
                </div>
                <div className="bg-gray-800 rounded-lg border border-gray-700/60 px-4 py-3 flex flex-col gap-1">
                  <span className="text-xs text-gray-400">Avg Latency</span>
                  <span className="text-sm font-medium text-body">
                    {typeof stats.avg_duration_ms === 'number' ? fmtDuration(stats.avg_duration_ms) : '—'}
                  </span>
                </div>
              </div>

              {/* Top functions table */}
              {topFunctions.length > 0 && (
                <div>
                  <p className="text-xs text-gray-500 mb-2">Top Functions</p>
                  <div className="rounded-lg overflow-hidden border border-gray-700/40">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-gray-800/80">
                          <th className="text-left px-3 py-2 text-gray-500 font-medium">Function</th>
                          <th className="text-right px-3 py-2 text-gray-500 font-medium">Calls</th>
                          <th className="text-right px-3 py-2 text-gray-500 font-medium">Success</th>
                          <th className="text-right px-3 py-2 text-gray-500 font-medium">Avg</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topFunctions.map((fn: any, i: number) => {
                          const fnSr = fn.total > 0 ? (fn.completed / fn.total) * 100 : 0;
                          return (
                            <tr key={fn.tool_name} className={i % 2 === 0 ? 'bg-gray-800/30' : ''}>
                              <td className="px-3 py-2 text-gray-300 font-mono">{fn.tool_name}</td>
                              <td className="px-3 py-2 text-right text-gray-400">{fn.total}</td>
                              <td className={`px-3 py-2 text-right font-medium ${srColor(fnSr)}`}>
                                {fn.total > 0 ? `${fnSr.toFixed(1)}%` : '—'}
                              </td>
                              <td className="px-3 py-2 text-right text-gray-400">
                                {typeof fn.avg_duration_ms === 'number' ? fmtDuration(fn.avg_duration_ms) : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* LLM Usage Today */}
        <div className="bg-gray-800/60 border border-gray-700/50 rounded-lg px-4 py-3 mb-5">
          <p className="text-xs text-gray-400 mb-3">LLM Usage Today</p>
          {llmUsage === null ? (
            <p className="text-xs text-gray-500 py-1">No data available</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <MetricCard label="Total Calls" value={String(llmUsage.total_calls ?? 0)} />
              <MetricCard label="Tokens In" value={
                (llmUsage.total_tokens_in ?? 0) >= 1_000_000
                  ? `${((llmUsage.total_tokens_in) / 1_000_000).toFixed(1)}M`
                  : (llmUsage.total_tokens_in ?? 0) >= 1_000
                  ? `${((llmUsage.total_tokens_in) / 1_000).toFixed(1)}K`
                  : String(llmUsage.total_tokens_in ?? 0)
              } />
              <MetricCard label="Tokens Out" value={
                (llmUsage.total_tokens_out ?? 0) >= 1_000_000
                  ? `${((llmUsage.total_tokens_out) / 1_000_000).toFixed(1)}M`
                  : (llmUsage.total_tokens_out ?? 0) >= 1_000
                  ? `${((llmUsage.total_tokens_out) / 1_000).toFixed(1)}K`
                  : String(llmUsage.total_tokens_out ?? 0)
              } />
              <MetricCard label="Avg Latency" value={
                (llmUsage.avg_latency_ms ?? 0) >= 1000
                  ? `${((llmUsage.avg_latency_ms) / 1000).toFixed(1)}s`
                  : `${llmUsage.avg_latency_ms ?? 0}ms`
              } />
              <MetricCard label="BYOLLM" value={String(llmUsage.byollm_users ?? 0)} />
              <MetricCard label="Failover" value={String(llmUsage.failover_events ?? 0)} />
            </div>
          )}
        </div>

        {/* Config metric cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <MetricCard label="Model" value={modelShort} />
          <MetricCard label="Tools" value={String(toolCount)} />
          <MetricCard label="Skeleton" value={skeletonSections === 0 ? 'None' : `${skeletonSections} sections`} />
          <MetricCard label="Alerts" value={alertsEnabled} />
        </div>

        {/* LLM Override status */}
        <div className="bg-gray-800/60 border border-gray-700/50 rounded-lg px-4 py-3 mb-4">
          <p className="text-xs text-gray-400 mb-1">LLM Override</p>
          <p className="text-sm text-body">{llmLabel}</p>
        </div>

        {/* Quick Stats */}
        <div className="bg-gray-800/60 border border-gray-700/50 rounded-lg px-4 py-3">
          <p className="text-xs text-gray-400 mb-2">Quick Stats</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Temperature</span>
              <span className="text-gray-300 font-mono">{models.temperature ?? 0.7}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Max Tokens</span>
              <span className="text-gray-300 font-mono">{models.max_tokens ?? 2048}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Session TTL</span>
              <span className="text-gray-300 font-mono">{session.timeout_hours ?? 24}h</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">History</span>
              <span className="text-gray-300 font-mono">{session.max_history ?? 40} msgs</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Router</span>
              <span className="text-gray-300 font-mono">{router.enabled !== false ? 'Enabled' : 'Disabled'}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Fallback</span>
              <span className="text-gray-300 font-mono">{router.fallback || 'first_tool'}</span>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

function ModelsSection({ data, onSave, saving, saved }: any) {
  const [d, setD] = useState(data || {});
  const u = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));
  const modelOpts = [
    { value: 'claude-opus-4-7', label: 'Claude Opus 4.7' },
    { value: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
    { value: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5' },
    { value: 'gpt-5', label: 'GPT-5' },
    { value: 'gpt-5-mini', label: 'GPT-5 Mini' },
    { value: 'gpt-5-nano', label: 'GPT-5 Nano' },
    { value: 'o3', label: 'OpenAI o3 (reasoning)' },
    { value: 'gpt-4.1', label: 'GPT-4.1' },
    { value: 'gpt-4.1-mini', label: 'GPT-4.1 Mini' },
    { value: 'gpt-4.1-nano', label: 'GPT-4.1 Nano' },
    { value: 'gpt-4o', label: 'GPT-4o' },
    { value: 'gpt-4o-mini', label: 'GPT-4o Mini' },
    { value: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4 (legacy)' },
    { value: 'claude-opus-4-20250514', label: 'Claude Opus 4 (legacy)' },
  ];
  return (
    <Card title="AI Models" onSave={() => onSave(d)} saving={saving} saved={saved}>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Primary Model"><Select value={d.primary_model || ''} onChange={v => u('primary_model', v)} options={modelOpts} /></Field>
        <Field label="Intake Model"><Select value={d.intake_model || ''} onChange={v => u('intake_model', v)} options={modelOpts} /></Field>
        <Field label="Analysis Model"><Select value={d.analysis_model || ''} onChange={v => u('analysis_model', v)} options={modelOpts} /></Field>
        <Field label="Router Model"><Select value={d.router_model || ''} onChange={v => u('router_model', v)} options={modelOpts} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-4 mt-3">
        <Field label="Temperature"><Input type="number" value={d.temperature ?? 0.7} onChange={(v: number) => u('temperature', v)} min={0} max={2} step={0.1} /></Field>
        <Field label="Max Tokens"><Input type="number" value={d.max_tokens ?? 2048} onChange={(v: number) => u('max_tokens', v)} min={256} max={8192} step={256} /></Field>
      </div>
    </Card>
  );
}

function PersonaSection({ data, onSave, saving, saved }: any) {
  const [d, setD] = useState(data || {});
  const u = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));
  return (
    <Card title="Persona & Behavior" onSave={() => onSave(d)} saving={saving} saved={saved}>
      <Field label="System Prompt -- Intake Mode">
        <textarea value={d.system_prompt_intake || ''} onChange={e => u('system_prompt_intake', e.target.value)} rows={4} className="field-chrome w-full px-3 py-2 border rounded-lg text-body text-sm focus:outline-none focus:border-blue-500 resize-y" placeholder="Leave empty for default Sharelock intake prompt" />
      </Field>
      <Field label="System Prompt -- Intelligence Mode">
        <textarea value={d.system_prompt_intelligence || ''} onChange={e => u('system_prompt_intelligence', e.target.value)} rows={4} className="field-chrome w-full px-3 py-2 border rounded-lg text-body text-sm focus:outline-none focus:border-blue-500 resize-y" placeholder="Leave empty for default Sharelock intelligence prompt" />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Language">
          <Select value={d.language || 'auto'} onChange={v => u('language', v)} options={[
            { value: 'auto', label: 'Auto-detect' }, { value: 'en', label: 'English' }, { value: 'ru', label: 'Russian' }, { value: 'es', label: 'Spanish' },
          ]} />
        </Field>
        <Field label="Tone">
          <Select value={d.tone || 'formal'} onChange={v => u('tone', v)} options={[
            { value: 'formal', label: 'Formal (Federal)' }, { value: 'professional', label: 'Professional' }, { value: 'casual', label: 'Casual' },
          ]} />
        </Field>
      </div>
      <div className="flex gap-6 mt-3">
        <Toggle checked={d.use_emojis ?? false} onChange={v => u('use_emojis', v)} label="Use emojis" />
        <Toggle checked={d.cite_sources ?? true} onChange={v => u('cite_sources', v)} label="Cite document sources" />
      </div>
    </Card>
  );
}

function SkeletonSection({ data }: { data: any }) {
  const sections = data?.sections || [];
  return (
    <Card title="Skeleton Sections">
      {sections.length === 0 ? (
        <p className="text-sm text-gray-500">No sections registered</p>
      ) : (
        <div className="space-y-3">
          {sections.map((s: any) => (
            <div key={s.section_name} className="p-3 bg-gray-800/50 rounded-lg border border-gray-700/50">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-body">{s.section_name}</span>
                <span className="text-xs text-gray-500">TTL: {s.ttl}s</span>
              </div>
              <div className="flex gap-4 text-xs text-gray-500">
                <span>Refresh: <code className="text-gray-400">{s.refresh_activity}</code></span>
                {s.alert_activity && <span>Alert: <code className="text-gray-400">{s.alert_activity}</code></span>}
              </div>
              <div className="mt-1.5">
                {s.alert_on_change ? (
                  <span className="text-xs bg-blue-900/30 text-blue-400 border border-blue-800/40 px-2 py-0.5 rounded-full">Alert on change</span>
                ) : (
                  <span className="text-xs text-gray-600">No alerts</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function AlertsSection({ data, onSave, saving, saved }: any) {
  const [d, setD] = useState(data || {});
  const u = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));
  return (
    <Card title="Proactive Alerts" onSave={() => onSave(d)} saving={saving} saved={saved}>
      <Toggle checked={d.enabled ?? true} onChange={v => u('enabled', v)} label="Enable proactive messaging" />
      <div className="grid grid-cols-2 gap-4 mt-3">
        <Field label="Cooldown (seconds)"><Input type="number" value={d.cooldown_seconds ?? 60} onChange={(v: number) => u('cooldown_seconds', v)} min={10} max={3600} /></Field>
        <Field label="Max alerts per hour"><Input type="number" value={d.max_per_hour ?? 10} onChange={(v: number) => u('max_per_hour', v)} min={1} max={100} /></Field>
      </div>
    </Card>
  );
}

function RouterSection({ data, onSave, saving, saved }: any) {
  const [d, setD] = useState(data || {});
  const u = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));
  return (
    <Card title="Context Router" onSave={() => onSave(d)} saving={saving} saved={saved}>
      <Toggle checked={d.enabled ?? true} onChange={v => u('enabled', v)} label="Enable LLM routing" />
      <div className="grid grid-cols-2 gap-4 mt-3">
        <Field label="Timeout (ms)"><Input type="number" value={d.timeout_ms ?? 3000} onChange={(v: number) => u('timeout_ms', v)} min={500} max={10000} step={500} /></Field>
        <Field label="Fallback">
          <Select value={d.fallback || 'first_tool'} onChange={v => u('fallback', v)} options={[
            { value: 'first_tool', label: 'Use first registered tool' },
            { value: 'all_tools', label: 'Pass all tools' },
            { value: 'error', label: 'Return error' },
          ]} />
        </Field>
      </div>
    </Card>
  );
}

function SessionSection({ data, onSave, saving, saved }: any) {
  const [d, setD] = useState(data || {});
  const u = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));
  return (
    <Card title="Session & History" onSave={() => onSave(d)} saving={saving} saved={saved}>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Session timeout (hours)"><Input type="number" value={d.timeout_hours ?? 24} onChange={(v: number) => u('timeout_hours', v)} min={1} max={168} /></Field>
        <Field label="Max history messages"><Input type="number" value={d.max_history ?? 40} onChange={(v: number) => u('max_history', v)} min={10} max={200} /></Field>
        <Field label="Compress at"><Input type="number" value={d.compress_at ?? 30} onChange={(v: number) => u('compress_at', v)} min={10} max={100} /></Field>
        <Field label="History TTL (days)"><Input type="number" value={d.history_ttl_days ?? 7} onChange={(v: number) => u('history_ttl_days', v)} min={1} max={90} /></Field>
      </div>
    </Card>
  );
}

function ToolsSection({ data }: { data: any[] }) {
  return (
    <Card title="Registered Tools">
      {(!data || data.length === 0) ? (
        <p className="text-sm text-gray-500">No tools registered. Start your worker to register tools.</p>
      ) : (
        <div className="space-y-3">
          {data.map((t: any) => (
            <div key={t.activity_name} className="p-3 bg-gray-800/50 rounded-lg border border-gray-700/50">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-body">{t.name}</span>
                <span className="text-xs bg-green-900/30 text-green-400 border-green-800/40 px-2 py-0.5 rounded-full">Registered</span>
              </div>
              <p className="text-xs text-gray-500 font-mono mb-1.5">{t.activity_name}</p>
              <div className="flex flex-wrap gap-1.5">
                {(t.domains || []).map((d: string) => (
                  <span key={d} className="text-xs bg-gray-800 text-gray-400 border border-gray-700/40 px-2 py-0.5 rounded-full">{d}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function KeysSection({ data, appId }: { data: any[]; appId: string }) {
  const [keys] = useState(data || []);

  return (
    <Card title="API Keys">
      {keys.length === 0 ? (
        <p className="text-sm text-gray-500">No API keys. Generate one to connect your worker.</p>
      ) : (
        <div className="space-y-2 mb-4">
          {keys.map((k: any) => (
            <div key={k.key_id} className="flex items-center justify-between p-3 bg-gray-800/50 rounded-lg border border-gray-700/50">
              <div>
                <code className="text-sm text-gray-300">{k.prefix}...</code>
                <span className="text-xs text-gray-500 ml-2">{k.scope}</span>
              </div>
              <span className="text-xs text-gray-600">{k.created_at?.split('T')[0]}</span>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-gray-600">API keys are managed via the Registry API. Use the CLI to generate new keys.</p>
    </Card>
  );
}

function MonitoringSection({ data }: { data: any }) {
  return (
    <Card title="Monitoring">
      <div className="space-y-3">
        <div className="flex items-center justify-between p-3 bg-gray-800/50 rounded-lg border border-gray-700/50">
          <span className="text-sm text-gray-300">Tracing (SigNoz)</span>
          <span className={`text-xs px-2 py-0.5 rounded-full border ${
            data?.tracing_enabled
              ? 'bg-green-900/30 text-green-400 border-green-800/40'
              : 'bg-gray-800 text-gray-500 border-gray-700'
          }`}>{data?.tracing_enabled ? 'Enabled' : 'Disabled'}</span>
        </div>
        <div className="flex items-center justify-between p-3 bg-gray-800/50 rounded-lg border border-gray-700/50">
          <span className="text-sm text-gray-300">Namespace</span>
          <code className="text-xs text-gray-400">{data?.namespace}</code>
        </div>
      </div>
    </Card>
  );
}
