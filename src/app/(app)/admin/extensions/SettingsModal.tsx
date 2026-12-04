'use client';
import { useState, useEffect, useCallback } from 'react';

interface Props {
  appId: string;
  appName: string;
  onClose: () => void;
}

export default function SettingsModal({ appId, appName, onClose }: Props) {
  const [settings, setSettings] = useState<any>(null);
  const [platformDefaults, setPlatformDefaults] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [activeTab, setActiveTab] = useState('general');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      fetch(`/api/admin/extensions/${appId}/settings`).then(r => r.ok ? r.json() : null),
      fetch('/api/admin/platform-config').then(r => r.ok ? r.json() : null),
    ]).then(([ext, platform]) => {
      if (ext) setSettings(ext);
      else setError('Failed to load settings');
      if (platform) setPlatformDefaults(platform);
      setLoading(false);
    }).catch(e => { setError(String(e)); setLoading(false); });
  }, [appId]);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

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
    { id: 'general', label: 'General' },
    { id: 'models', label: 'AI Models' },
    { id: 'persona', label: 'Persona' },
    { id: 'skeleton', label: 'Skeleton' },
    { id: 'alerts', label: 'Alerts' },
    { id: 'router', label: 'Router' },
    { id: 'session', label: 'Session' },
    { id: 'context', label: 'Context' },
    { id: 'tools', label: 'Tools' },
    { id: 'keys', label: 'API Keys' },
    { id: 'monitoring', label: 'Monitoring' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Overlay */}
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-app border border-gray-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col mx-4">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800 flex-shrink-0">
          <div>
            <h2 className="text-lg font-bold text-body">{appName}</h2>
            <p className="text-xs text-gray-500 font-mono mt-0.5">{settings?.general?.namespace || appId}</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-body hover:bg-gray-800 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-0.5 px-6 border-b border-gray-800 overflow-x-auto flex-shrink-0">
          {tabs.map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === t.id
                  ? 'border-blue-500 text-body'
                  : 'border-transparent text-gray-500 hover:text-gray-300'
              }`}
            >{t.label}</button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading && <div className="text-center py-12 text-gray-500">Loading settings...</div>}
          {error && <div className="text-center py-12 text-red-400">{error}</div>}
          {settings && (
            <>
              {activeTab === 'general' && <GeneralTab data={settings.general} onSave={(d: any) => save('general', d)} saving={saving} saved={saved === 'general'} />}
              {activeTab === 'models' && <ModelsTab data={settings.models} onSave={(d: any) => save('models', d)} saving={saving} saved={saved === 'models'} />}
              {activeTab === 'persona' && <PersonaTab data={settings.persona} onSave={(d: any) => save('persona', d)} saving={saving} saved={saved === 'persona'} />}
              {activeTab === 'skeleton' && <SkeletonTab data={settings.skeleton} appId={appId} />}
              {activeTab === 'alerts' && <AlertsTab data={settings.alerts} onSave={(d: any) => save('alerts', d)} saving={saving} saved={saved === 'alerts'} />}
              {activeTab === 'router' && <RouterTab data={settings.router} onSave={(d: any) => save('router', d)} saving={saving} saved={saved === 'router'} />}
              {activeTab === 'session' && <SessionTab data={settings.session} onSave={(d: any) => save('session', d)} saving={saving} saved={saved === 'session'} />}
              {activeTab === 'context' && <ContextTab data={settings.context} platformDefaults={platformDefaults} onSave={(d: any) => save('context', d)} saving={saving} saved={saved === 'context'} />}
              {activeTab === 'tools' && <ToolsTab data={settings.tools} />}
              {activeTab === 'keys' && <KeysTab data={settings.keys} />}
              {activeTab === 'monitoring' && <MonitoringTab data={settings.monitoring} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* -- Shared Components --------------------------------------------------- */

function SaveBtn({ onClick, saving, saved }: { onClick: () => void; saving: boolean; saved: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={saving}
      className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-all ${
        saved ? 'bg-green-900/30 text-green-400 border border-green-800/40'
          : 'bg-blue-600 hover:bg-blue-500 text-white'
      } disabled:opacity-50`}
    >{saved ? 'Saved' : saving ? 'Saving...' : 'Save Changes'}</button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="mb-3 last:mb-0"><label className="block text-xs text-gray-400 mb-1">{label}</label>{children}</div>;
}

function Input({ value, onChange, type = 'text', ...props }: any) {
  return (
    <input
 type={type}
 value={value ?? ''}
 onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange(type === 'number' ? Number(e.target.value) : e.target.value)}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-body text-sm focus:outline-none focus:border-blue-500"
 {...props}
 />
  );
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <select
      value={value ?? ''}
      onChange={(e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value)}
      className="w-full px-3 py-2 bg-gray-900 border border-gray-700 rounded-lg text-body text-sm focus:outline-none focus:border-blue-500"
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
        className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer ${checked ? 'bg-blue-600' : 'bg-gray-700'}`}
      >
        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </div>
      <span className="text-sm text-gray-300">{label}</span>
    </label>
  );
}

/* -- Tab Components ------------------------------------------------------ */

function GeneralTab({ data, onSave, saving, saved }: any) {
  const [name, setName] = useState(data?.display_name || '');
  const [status, setStatus] = useState(data?.status || 'active');
  return (
    <div>
      <div className="flex justify-end mb-4">
        <SaveBtn onClick={() => onSave({ display_name: name, status })} saving={saving} saved={saved} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Display Name"><Input value={name} onChange={setName} /></Field>
        <Field label="Status">
          <Select value={status} onChange={setStatus} options={[
            { value: 'active', label: 'Active' },
            { value: 'suspended', label: 'Suspended' },
          ]} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4 mt-4 opacity-60">
        <Field label="App ID"><p className="text-sm text-gray-500 font-mono">{data?.app_id}</p></Field>
        <Field label="Namespace"><p className="text-sm text-gray-500 font-mono">{data?.namespace}</p></Field>
        <Field label="Created"><p className="text-sm text-gray-500">{data?.created_at?.split('T')[0]}</p></Field>
      </div>
    </div>
  );
}

function ModelsTab({ data, onSave, saving, saved }: any) {
  const [d, setD] = useState(data || {});
  const u = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));
  const models = [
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
    <div>
      <div className="flex justify-end mb-4"><SaveBtn onClick={() => onSave(d)} saving={saving} saved={saved} /></div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Primary Model"><Select value={d.primary_model || ''} onChange={v => u('primary_model', v)} options={models} /></Field>
        <Field label="Intake Model"><Select value={d.intake_model || ''} onChange={v => u('intake_model', v)} options={models} /></Field>
        <Field label="Analysis Model"><Select value={d.analysis_model || ''} onChange={v => u('analysis_model', v)} options={models} /></Field>
        <Field label="Router Model"><Select value={d.router_model || ''} onChange={v => u('router_model', v)} options={models} /></Field>
        <Field label="Temperature"><Input type="number" value={d.temperature ?? 0.7} onChange={(v: number) => u('temperature', v)} min={0} max={2} step={0.1} /></Field>
        <Field label="Max Tokens"><Input type="number" value={d.max_tokens ?? 2048} onChange={(v: number) => u('max_tokens', v)} min={256} max={8192} step={256} /></Field>
      </div>
    </div>
  );
}

function PersonaTab({ data, onSave, saving, saved }: any) {
  const [d, setD] = useState(data || {});
  const u = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));
  return (
    <div>
      <div className="flex justify-end mb-4"><SaveBtn onClick={() => onSave(d)} saving={saving} saved={saved} /></div>
      <Field label="System Prompt -- Intake Mode">
        <textarea value={d.system_prompt_intake || ''} onChange={e => u('system_prompt_intake', e.target.value)} rows={4} className="field-chrome w-full px-3 py-2 border rounded-lg text-body text-sm focus:outline-none focus:border-blue-500 resize-y" placeholder="Leave empty for default" />
      </Field>
      <Field label="System Prompt -- Intelligence Mode">
        <textarea value={d.system_prompt_intelligence || ''} onChange={e => u('system_prompt_intelligence', e.target.value)} rows={4} className="field-chrome w-full px-3 py-2 border rounded-lg text-body text-sm focus:outline-none focus:border-blue-500 resize-y" placeholder="Leave empty for default" />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Language">
          <Select value={d.language || 'auto'} onChange={v => u('language', v)} options={[
            { value: 'auto', label: 'Auto-detect' }, { value: 'en', label: 'English' }, { value: 'ru', label: 'Russian' },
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
    </div>
  );
}

function SkeletonTab({ data, appId }: { data: any; appId: string }) {
  const [sections, setSections] = useState(data?.sections || []);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [error, setError] = useState("");

  const updateSection = (idx: number, key: string, value: any) => {
    setSections((prev: any[]) => prev.map((s: any, i: number) => i === idx ? { ...s, [key]: value } : s));
    setIsSaved(false);
    setError("");
  };

  const doSave = async () => {
    setIsSaving(true);
    setError("");
    setIsSaved(false);
    const payload = {
      skeleton: {
        sections: sections.map((s: any) => ({
          section_name: s.section_name,
          ttl: Number(s.ttl),
          alert_on_change: !!s.alert_on_change,
        })),
      },
    };
    try {
      const res = await fetch("/api/admin/extensions/" + appId + "/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const result = await res.json();
        setIsSaved(true);
        setTimeout(() => setIsSaved(false), 4000);
      } else {
        const errData = await res.text();
        setError("Save failed: " + res.status + " " + errData.slice(0, 100));
      }
    } catch (e: any) {
      setError("Network error: " + (e?.message || String(e)));
    } finally {
      setIsSaving(false);
    }
  };

  const TTL_OPTS = [
    { value: 15, label: "15 seconds" }, { value: 30, label: "30 seconds" },
    { value: 60, label: "1 minute" }, { value: 120, label: "2 minutes" },
    { value: 300, label: "5 minutes" }, { value: 600, label: "10 minutes" },
    { value: 3600, label: "1 hour" },
  ];

  if (sections.length === 0) return <p className="text-sm text-gray-500">No sections registered</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        {error && <p className="text-xs text-red-400">{error}</p>}
        {!error && <div />}
        <button
          onClick={doSave}
          disabled={isSaving}
          className={"px-4 py-2 rounded-lg text-sm font-medium transition-all " + (
            isSaved ? "bg-green-900/30 text-green-400 border border-green-800/40"
              : "bg-blue-600 hover:bg-blue-500 text-white"
          ) + (isSaving ? " opacity-50 cursor-wait" : "")}
        >
          {isSaved ? "Saved & Applied!" : isSaving ? "Saving..." : "Save Changes"}
        </button>
      </div>
      <div className="space-y-3">
        {sections.map((s: any, idx: number) => (
          <div key={s.section_name} className="p-4 bg-gray-900 rounded-xl border border-gray-800">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-body">
                {String(s.section_name || "").replace(/_/g, " ").split(" ").map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")}
              </span>
              <Toggle checked={!!s.alert_on_change} onChange={(v: boolean) => updateSection(idx, "alert_on_change", v)} label="Alert on change" />
            </div>
            <div className="flex items-center gap-3 mb-2">
              <span className="text-xs text-gray-400">Refresh every</span>
              <select
                value={Number(s.ttl)}
                onChange={e => updateSection(idx, "ttl", Number(e.target.value))}
                className="px-3 py-1.5 bg-gray-800 border border-gray-700 rounded-lg text-body text-xs focus:outline-none focus:border-blue-500"
              >
                {TTL_OPTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
            <div className="text-xs text-gray-500 space-y-0.5">
              <p>Refresh: <code className="text-gray-400">{s.refresh_activity}</code></p>
              {s.alert_activity && <p>Alert: <code className="text-gray-400">{s.alert_activity}</code></p>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AlertsTab({ data, onSave, saving, saved }: any) {
  const [d, setD] = useState(data || {});
  const u = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));
  return (
    <div>
      <div className="flex justify-end mb-4"><SaveBtn onClick={() => onSave(d)} saving={saving} saved={saved} /></div>
      <Toggle checked={d.enabled ?? true} onChange={v => u('enabled', v)} label="Enable proactive messaging" />
      <div className="grid grid-cols-2 gap-4 mt-4">
        <Field label="Cooldown (seconds)"><Input type="number" value={d.cooldown_seconds ?? 60} onChange={(v: number) => u('cooldown_seconds', v)} min={10} /></Field>
        <Field label="Max alerts per hour"><Input type="number" value={d.max_per_hour ?? 10} onChange={(v: number) => u('max_per_hour', v)} min={1} max={100} /></Field>
      </div>
    </div>
  );
}

function RouterTab({ data, onSave, saving, saved }: any) {
  const [d, setD] = useState(data || {});
  const u = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));
  return (
    <div>
      <div className="flex justify-end mb-4"><SaveBtn onClick={() => onSave(d)} saving={saving} saved={saved} /></div>
      <Toggle checked={d.enabled ?? true} onChange={v => u('enabled', v)} label="Enable LLM routing" />
      <div className="grid grid-cols-2 gap-4 mt-4">
        <Field label="Timeout (ms)"><Input type="number" value={d.timeout_ms ?? 3000} onChange={(v: number) => u('timeout_ms', v)} min={500} max={10000} step={500} /></Field>
        <Field label="Fallback">
          <Select value={d.fallback || 'first_tool'} onChange={v => u('fallback', v)} options={[
            { value: 'first_tool', label: 'First tool' }, { value: 'all_tools', label: 'All tools' }, { value: 'error', label: 'Error' },
          ]} />
        </Field>
      </div>
    </div>
  );
}

function SessionTab({ data, onSave, saving, saved }: any) {
  const [d, setD] = useState(data || {});
  const u = (k: string, v: any) => setD((p: any) => ({ ...p, [k]: v }));
  return (
    <div>
      <div className="flex justify-end mb-4"><SaveBtn onClick={() => onSave(d)} saving={saving} saved={saved} /></div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Session timeout (hours)"><Input type="number" value={d.timeout_hours ?? 24} onChange={(v: number) => u('timeout_hours', v)} /></Field>
        <Field label="Max history messages"><Input type="number" value={d.max_history ?? 40} onChange={(v: number) => u('max_history', v)} /></Field>
        <Field label="Compress at"><Input type="number" value={d.compress_at ?? 30} onChange={(v: number) => u('compress_at', v)} /></Field>
        <Field label="History TTL (days)"><Input type="number" value={d.history_ttl_days ?? 7} onChange={(v: number) => u('history_ttl_days', v)} /></Field>
      </div>
    </div>
  );
}

function ContextTab({ data, platformDefaults, onSave, saving, saved }: { data: any; platformDefaults: any; onSave: (d: any) => void; saving: boolean; saved: boolean }) {
  // Platform defaults for placeholder display
  const pf = platformDefaults || {};
  const dfRounds = pf.default_max_tool_rounds ?? 10;
  const dfResult = pf.default_max_result_tokens ?? 3000;
  const dfRecent = pf.default_keep_recent ?? 6;

  // Extension-specific values: empty string = inherit from platform default
  const [maxRounds, setMaxRounds] = useState<string>(data?.max_tool_rounds != null ? String(data.max_tool_rounds) : '');
  const [maxResultTokens, setMaxResultTokens] = useState<string>(data?.max_result_tokens != null ? String(data.max_result_tokens) : '');
  const [keepRecent, setKeepRecent] = useState<string>(data?.keep_recent_verbatim != null ? String(data.keep_recent_verbatim) : '');

  const buildSaveData = () => {
    const d: any = {};
    if (maxRounds !== '') d.max_tool_rounds = Number(maxRounds);
    if (maxResultTokens !== '') d.max_result_tokens = Number(maxResultTokens);
    if (keepRecent !== '') d.keep_recent_verbatim = Number(keepRecent);
    return d;
  };

  return (
    <div className="space-y-6">
      <p className="text-xs text-gray-500">Per-extension context limits. Empty = inherit from platform defaults (shown as placeholder).</p>

      <Field label="Max tool rounds">
        <div className="flex items-center gap-3">
          <input
 type="number"
 min={1}
 max={30}
 value={maxRounds}
 onChange={e => setMaxRounds(e.target.value)}
 placeholder={String(dfRounds)}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-body text-sm focus:outline-none focus:border-blue-500"
 />
          <span className="text-xs text-gray-500 flex-shrink-0">Platform default: {dfRounds}</span>
        </div>
      </Field>

      <Field label="Max result size (tokens)">
        <div className="flex items-center gap-3">
          <input
 type="number"
 min={500}
 max={20000}
 value={maxResultTokens}
 onChange={e => setMaxResultTokens(e.target.value)}
 placeholder={String(dfResult)}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-body text-sm focus:outline-none focus:border-blue-500"
 />
          <span className="text-xs text-gray-500 flex-shrink-0">Platform default: {dfResult}</span>
        </div>
      </Field>

      <Field label="Keep recent verbatim">
        <div className="flex items-center gap-3">
          <input
 type="number"
 min={2}
 max={20}
 value={keepRecent}
 onChange={e => setKeepRecent(e.target.value)}
 placeholder={String(dfRecent)}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-body text-sm focus:outline-none focus:border-blue-500"
 />
          <span className="text-xs text-gray-500 flex-shrink-0">Platform default: {dfRecent}</span>
        </div>
      </Field>

      <div className="flex items-center gap-3">
        <SaveBtn onClick={() => onSave(buildSaveData())} saving={saving} saved={saved} />
        {(maxRounds !== '' || maxResultTokens !== '' || keepRecent !== '') && (
          <button
            onClick={() => { setMaxRounds(''); setMaxResultTokens(''); setKeepRecent(''); }}
            className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
          >
            Clear overrides (use platform defaults)
          </button>
        )}
      </div>
    </div>
  );
}

function ToolsTab({ data }: any) {
  return (!data || data.length === 0) ? <p className="text-sm text-gray-500">No tools registered</p> : (
    <div className="space-y-3">
      {data.map((t: any) => (
        <div key={t.activity_name} className="p-4 bg-gray-900 rounded-xl border border-gray-800">
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm font-medium text-body">{t.name}</span>
            <span className="text-xs bg-green-900/30 text-green-400 border border-green-800/40 px-2 py-0.5 rounded-full">Active</span>
          </div>
          <p className="text-xs text-gray-500 font-mono mb-2">{t.activity_name}</p>
          <div className="flex flex-wrap gap-1.5">
            {(t.domains || []).map((d: string) => (
              <span key={d} className="text-xs bg-gray-800 text-gray-400 border border-gray-700/40 px-2 py-0.5 rounded-full">{d}</span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function KeysTab({ data }: any) {
  return (!data || data.length === 0) ? <p className="text-sm text-gray-500">No API keys</p> : (
    <div className="space-y-2">
      {data.map((k: any) => (
        <div key={k.key_id} className="flex items-center justify-between p-3 bg-gray-900 rounded-lg border border-gray-800">
          <div>
            <code className="text-sm text-gray-300">{k.prefix}...</code>
            <span className="text-xs text-gray-500 ml-2">{k.scope}</span>
          </div>
          <span className="text-xs text-gray-600">{k.created_at?.split('T')[0]}</span>
        </div>
      ))}
    </div>
  );
}

function MonitoringTab({ data }: any) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between p-4 bg-gray-900 rounded-xl border border-gray-800">
        <span className="text-sm text-gray-300">Tracing (SigNoz)</span>
        <span className={`text-xs px-2 py-0.5 rounded-full border ${
          data?.tracing_enabled
            ? 'bg-green-900/30 text-green-400 border-green-800/40'
            : 'bg-gray-800 text-gray-500 border-gray-700'
        }`}>{data?.tracing_enabled ? 'Enabled' : 'Disabled'}</span>
      </div>
      <div className="flex items-center justify-between p-4 bg-gray-900 rounded-xl border border-gray-800">
        <span className="text-sm text-gray-300">Namespace</span>
        <code className="text-xs text-gray-400">{data?.namespace}</code>
      </div>
    </div>
  );
}
