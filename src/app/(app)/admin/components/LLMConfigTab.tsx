'use client';
import { useState, useEffect, useCallback } from 'react';
import { useToast } from '@/components/ui/Toast';
import LoadingSkeleton from '@/components/ui/LoadingSkeleton';
import MetricCard from '@/components/ui/MetricCard';

// ── Known model lists per provider ────────────────────────────────────────────

type ProviderKey = 'anthropic' | 'openai' | 'google' | 'custom';

const PROVIDERS: { value: ProviderKey; label: string }[] = [
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'google', label: 'Google' },
  { value: 'custom', label: 'Custom (OpenAI-compatible)' },
];

// Available providers fetched dynamically from Auth Gateway
// Fallback to anthropic+openai+custom if fetch fails
const DEFAULT_AVAILABLE = new Set<string>(['anthropic', 'openai', 'custom']);

const MODELS: Record<ProviderKey, string[]> = {
  anthropic: [
    'claude-opus-4-7',
    'claude-sonnet-4-6',
    'claude-haiku-4-5-20251001',
    'claude-sonnet-4-20250514',
    'claude-opus-4-20250514',
  ],
  openai: [
    'gpt-5',
    'gpt-5-mini',
    'gpt-5-nano',
    'o3',
    'gpt-4.1',
    'gpt-4.1-mini',
    'gpt-4.1-nano',
    'gpt-4o',
    'gpt-4o-mini',
  ],
  google: ['gemini-2.5-pro', 'gemini-2.5-flash'],
  custom: [],
};

const PURPOSE_LABELS: { key: string; label: string; description: string }[] = [
  { key: 'routing', label: 'Routing', description: 'Intent detection & hub routing: fast/cheap' },
  { key: 'execution', label: 'Execution', description: 'Tool use & task execution: accurate' },
  { key: 'navigate', label: 'Navigate', description: 'Conversational replies & navigation' },
];

// ── Helper sub-components ─────────────────────────────────────────────────────

function SectionHeader({
  title,
  subtitle,
  open,
  onToggle,
}: {
  title: string;
  subtitle?: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      onClick={onToggle}
      className="w-full flex items-center justify-between py-2 text-left group"
    >
      <div>
        <p className="text-sm font-medium text-body">{title}</p>
        {subtitle && <p className="text-[11px] text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      <svg
        className={`w-4 h-4 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`}
        fill="none"
        viewBox="0 0 24 24"
        strokeWidth={2}
        stroke="currentColor"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
      </svg>
    </button>
  );
}

function ProviderModelSelect({
  provider,
  model,
  apiKey,
  baseUrl,
  showApiKey,
  showBaseUrl,
  onProviderChange,
  onModelChange,
  onApiKeyChange,
  onBaseUrlChange,
  onTest,
  testing,
  testResult,
  availableProviders,
}: {
  provider: ProviderKey;
  model: string;
  apiKey?: string;
  baseUrl?: string;
  showApiKey?: boolean;
  showBaseUrl?: boolean;
  onProviderChange: (v: ProviderKey) => void;
  onModelChange: (v: string) => void;
  onApiKeyChange?: (v: string) => void;
  onBaseUrlChange?: (v: string) => void;
  onTest?: () => void;
  testing?: boolean;
  testResult?: { ok: boolean; message: string } | null;
  availableProviders?: Set<string>;
}) {
  const knownModels = MODELS[provider] || [];
  const isCustomProvider = provider === 'custom';
  const _available = availableProviders ?? DEFAULT_AVAILABLE;

  return (
    <div className="space-y-2">
      {/* Provider */}
      <div>
        <label className="text-xs text-gray-400 mb-1 block">Provider</label>
        <select
          value={provider}
          onChange={e => onProviderChange(e.target.value as ProviderKey)}
          className="w-full px-3 py-1.5 bg-gray-800 border border-gray-700 rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
        >
          {PROVIDERS.map(p => (
            <option
              key={p.value}
              value={p.value}
              disabled={!_available.has(p.value)}
              className={!_available.has(p.value) ? 'text-gray-500' : ''}
            >
              {p.label}{!_available.has(p.value) ? ' (no API key)' : ''}
            </option>
          ))}
        </select>
      </div>

      {/* Model */}
      <div>
        <label className="text-xs text-gray-400 mb-1 block">Model</label>
        {isCustomProvider ? (
          <input
 type="text"
 value={model}
 onChange={e => onModelChange(e.target.value)}
 placeholder="e.g. mistral-7b-instruct"
 className="field-chrome w-full px-3 py-1.5 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
 />
        ) : (
          <select
            value={model}
            onChange={e => onModelChange(e.target.value)}
            className="w-full px-3 py-1.5 bg-gray-800 border border-gray-700 rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
          >
            {knownModels.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        )}
      </div>

      {/* Base URL (custom only) */}
      {showBaseUrl && isCustomProvider && (
        <div>
          <label className="text-xs text-gray-400 mb-1 block">Base URL</label>
          <input
 type="text"
 value={baseUrl || ''}
 onChange={e => onBaseUrlChange?.(e.target.value)}
 placeholder="https://api.example.com/v1"
 className="field-chrome w-full px-3 py-1.5 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
 />
        </div>
      )}

      {/* API Key */}
      {showApiKey && (
        <div>
          <label className="text-xs text-gray-400 mb-1 block">API Key</label>
          <div className="flex gap-2">
            <input
 type="password"
 value={apiKey || ''}
 onChange={e => onApiKeyChange?.(e.target.value)}
 placeholder="•••••••• (leave blank to keep current)"
 className="field-chrome flex-1 px-3 py-1.5 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
 />
            {onTest && (
              <button
                onClick={onTest}
                disabled={testing}
                className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 rounded-lg text-xs text-body transition-colors whitespace-nowrap"
              >
                {testing ? 'Testing…' : 'Test'}
              </button>
            )}
          </div>
          {testResult && (
            <p className={`text-[11px] mt-1 ${testResult.ok ? 'text-green-400' : 'text-red-400'}`}>
              {testResult.message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface LLMConfig {
  provider: ProviderKey;
  model: string;
  api_key?: string;
  base_url?: string;
  routing_model?: string;
  routing_provider?: ProviderKey;
  execution_model?: string;
  execution_provider?: ProviderKey;
  navigate_model?: string;
  navigate_provider?: ProviderKey;
  failover_enabled?: boolean;
  failover_provider?: ProviderKey;
  failover_model?: string;
  failover_api_key?: string;
  extension_overrides?: Record<string, { provider?: string; model: string }>;
}

interface UsageData {
  total_calls?: number;
  total_actions?: number;
  byollm_actions?: number;
  platform_actions?: number;
  tokens_in?: number;
  tokens_out?: number;
  total_tokens_in?: number;
  total_tokens_out?: number;
  byollm_users?: number;
  failover_events?: number;
  avg_latency_ms?: number;
}

export default function LLMConfigTab() {
  const { toast } = useToast();
  const [config, setConfig] = useState<LLMConfig | null>(null);
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  // Collapse state
  const [purposeOpen, setPurposeOpen] = useState(true);
  const [failoverOpen, setFailoverOpen] = useState(false);
  const [overridesOpen, setOverridesOpen] = useState(false);

  // Per-purpose "same as default" toggles
  const [routingSame, setRoutingSame] = useState(true);
  const [executionSame, setExecutionSame] = useState(true);
  const [navigateSame, setNavigateSame] = useState(true);

  // Test connection state
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [failoverTesting, setFailoverTesting] = useState(false);
  const [failoverTestResult, setFailoverTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // Available providers (dynamic from server ENV)
  const [availableProviders, setAvailableProviders] = useState<Set<string>>(DEFAULT_AVAILABLE);

  // Editing extension override
  const [editingExt, setEditingExt] = useState<string | null>(null);
  const [editExtModel, setEditExtModel] = useState('');

  // Load config + usage + available providers
  useEffect(() => {
    Promise.all([
      fetch('/api/admin/llm/config').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/settings/llm/usage').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/admin/llm/providers').then(r => r.ok ? r.json() : null).catch(() => null),
    ]).then(([cfg, usg, providers]) => {
      if (Array.isArray(providers) && providers.length > 0) {
        setAvailableProviders(new Set(providers.map((p: any) => p.provider)));
      }
      if (cfg) {
        setConfig(cfg);
        // Detect if per-purpose models differ from default
        setRoutingSame(!cfg.routing_model || cfg.routing_model === cfg.model);
        setExecutionSame(!cfg.execution_model || cfg.execution_model === cfg.model);
        setNavigateSame(!cfg.navigate_model || cfg.navigate_model === cfg.model);
      } else {
        // Sensible defaults when gateway is unreachable
        setConfig({
          provider: 'anthropic',
          model: 'claude-haiku-4-5-20251001',
          failover_enabled: false,
          extension_overrides: {},
        });
      }
      if (usg) setUsage(usg);
    }).finally(() => setLoading(false));
  }, []);

  const patch = useCallback((updates: Partial<LLMConfig>) => {
    setConfig(prev => prev ? { ...prev, ...updates } : prev);
    setDirty(true);
  }, []);

  // When provider changes, reset model to first known model
  const handleProviderChange = (provider: ProviderKey) => {
    const firstModel = MODELS[provider][0] || '';
    patch({ provider, model: firstModel });
    setTestResult(null);
  };

  const handleTestConnection = async () => {
    if (!config) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/llm/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: {
            provider: config.provider,
            model: config.model,
            api_key: config.api_key,
            base_url: config.base_url,
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setTestResult({ ok: false, message: err.error || `HTTP ${res.status}` });
      } else {
        const data = await res.json();
        setTestResult({ ok: true, message: data.message || 'Connection successful' });
      }
    } catch {
      setTestResult({ ok: false, message: 'Network error' });
    }
    setTesting(false);
  };

  const handleFailoverTest = async () => {
    if (!config) return;
    setFailoverTesting(true);
    setFailoverTestResult(null);
    try {
      const res = await fetch('/api/admin/llm/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          config: {
            provider: config.failover_provider,
            model: config.failover_model,
            api_key: config.failover_api_key,
          },
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setFailoverTestResult({ ok: false, message: err.error || `HTTP ${res.status}` });
      } else {
        const data = await res.json();
        setFailoverTestResult({ ok: true, message: data.message || 'Failover connection successful' });
      }
    } catch {
      setFailoverTestResult({ ok: false, message: 'Network error' });
    }
    setFailoverTesting(false);
  };

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    try {
      // Build payload, omit empty api_key so backend keeps existing
      const payload: any = {
        provider: config.provider,
        model: config.model,
        failover_enabled: config.failover_enabled,
        extension_overrides: config.extension_overrides || {},
      };
      if (config.api_key) payload.api_key = config.api_key;
      if (config.base_url) payload.base_url = config.base_url;

      // Per-purpose models, include when user explicitly set to custom
      if (!routingSame) {
        payload.routing_model = config.routing_model || config.model;
        payload.routing_provider = config.routing_provider || config.provider;
      }
      if (!executionSame) {
        payload.execution_model = config.execution_model || config.model;
        payload.execution_provider = config.execution_provider || config.provider;
      }
      if (!navigateSame) {
        payload.navigate_model = config.navigate_model || config.model;
        payload.navigate_provider = config.navigate_provider || config.provider;
      }

      // Failover
      if (config.failover_enabled) {
        payload.failover_provider = config.failover_provider;
        payload.failover_model = config.failover_model;
        if (config.failover_api_key) payload.failover_api_key = config.failover_api_key;
      }

      const res = await fetch('/api/admin/llm/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast(err.error || 'Failed to save', 'error');
      } else {
        toast('LLM config saved');
        setDirty(false);
      }
    } catch {
      toast('Network error', 'error');
    }
    setSaving(false);
  };

  const saveExtOverride = (extId: string) => {
    const overrides = { ...(config?.extension_overrides || {}) };
    if (editExtModel) {
      overrides[extId] = { model: editExtModel };
    }
    patch({ extension_overrides: overrides });
    setEditingExt(null);
    setEditExtModel('');
  };

  const resetExtOverride = (extId: string) => {
    const overrides = { ...(config?.extension_overrides || {}) };
    delete overrides[extId];
    patch({ extension_overrides: overrides });
  };

  if (loading) return <LoadingSkeleton lines={8} />;
  if (!config) return <p className="text-sm text-red-400">Failed to load LLM config.</p>;

  const overrideEntries = Object.entries(config.extension_overrides || {});

  return (
    <div className="space-y-4">

      {/* ── Default Provider ─────────────────────────────────────────── */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
        <p className="text-sm font-medium text-body mb-3">Default Provider</p>
        <ProviderModelSelect
          provider={config.provider}
          model={config.model}
          apiKey={config.api_key}
          baseUrl={config.base_url}
          showApiKey
          showBaseUrl
          onProviderChange={handleProviderChange}
          onModelChange={v => patch({ model: v })}
          onApiKeyChange={v => { patch({ api_key: v }); setTestResult(null); }}
          onBaseUrlChange={v => patch({ base_url: v })}
          onTest={handleTestConnection}
          testing={testing}
          testResult={testResult}
          availableProviders={availableProviders}
        />
      </div>

      {/* ── Per Purpose ──────────────────────────────────────────────── */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
        <SectionHeader
          title="Per Purpose"
          subtitle="Override model for routing, execution, and navigation"
          open={purposeOpen}
          onToggle={() => setPurposeOpen(o => !o)}
        />
        {purposeOpen && (
          <div className="mt-3 space-y-4 divide-y divide-gray-800">
            {PURPOSE_LABELS.map(({ key, label, description }) => {
              const isSame =
                key === 'routing' ? routingSame :
                key === 'execution' ? executionSame :
                navigateSame;
              const setSame =
                key === 'routing' ? setRoutingSame :
                key === 'execution' ? setExecutionSame :
                setNavigateSame;
              const modelKey = `${key}_model` as keyof LLMConfig;
              const providerKey = `${key}_provider` as keyof LLMConfig;
              const currentModel = (config[modelKey] as string) || config.model;
              const currentProvider = (config[providerKey] as ProviderKey) || config.provider;

              return (
                <div key={key} className="pt-4 first:pt-0">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="text-xs font-medium text-gray-300">{label}</p>
                      <p className="text-[11px] text-gray-500">{description}</p>
                    </div>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <span className="text-[11px] text-gray-500">
                        {isSame ? 'Same as default' : 'Custom'}
                      </span>
                      <div
                        onClick={() => {
                          const newSame = !isSame;
                          setSame(newSame);
                          if (newSame) {
                            // reverting to same, clear custom values
                            patch({
                              [modelKey]: undefined,
                              [providerKey]: undefined,
                            } as any);
                          } else {
                            // switching to custom, initialize with current default
                            patch({
                              [modelKey]: config.model,
                              [providerKey]: config.provider,
                            } as any);
                          }
                        }}
                        className={`w-8 h-4 rounded-full transition-colors cursor-pointer ${isSame ? 'bg-gray-700' : 'bg-blue-600'}`}
                      >
                        <div className={`w-3 h-3 bg-white rounded-full m-0.5 transition-transform ${isSame ? '' : 'translate-x-4'}`} />
                      </div>
                    </label>
                  </div>
                  {!isSame && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-gray-400 mb-1 block">Provider</label>
                        <select
                          value={currentProvider}
                          onChange={e => {
                            const newProvider = e.target.value as ProviderKey;
                            const firstModel = MODELS[newProvider]?.[0] || '';
                            patch({ [providerKey]: newProvider, [modelKey]: firstModel } as any);
                          }}
                          className="w-full px-2 py-1.5 bg-gray-800 border border-gray-700 rounded-lg text-xs text-body focus:border-blue-500 focus:outline-none"
                        >
                          {PROVIDERS.map(p => (
                            <option
                              key={p.value}
                              value={p.value}
                              disabled={!availableProviders.has(p.value)}
                              className={!availableProviders.has(p.value) ? 'text-gray-500' : ''}
                            >
                              {p.label}{!availableProviders.has(p.value) ? ' (no API key)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[11px] text-gray-400 mb-1 block">Model</label>
                        {currentProvider === 'custom' ? (
                          <input
 type="text"
 value={currentModel}
 onChange={e => patch({ [modelKey]: e.target.value } as any)}
 placeholder="model-name"
 className="field-chrome w-full px-2 py-1.5 border rounded-lg text-xs text-body focus:border-blue-500 focus:outline-none"
 />
                        ) : (
                          <select
                            value={currentModel}
                            onChange={e => patch({ [modelKey]: e.target.value } as any)}
                            className="w-full px-2 py-1.5 bg-gray-800 border border-gray-700 rounded-lg text-xs text-body focus:border-blue-500 focus:outline-none"
                          >
                            {(MODELS[currentProvider] || []).map(m => (
                              <option key={m} value={m}>{m}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Failover ─────────────────────────────────────────────────── */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
        <SectionHeader
          title="Failover"
          subtitle="Fallback provider when primary is unavailable"
          open={failoverOpen}
          onToggle={() => setFailoverOpen(o => !o)}
        />
        {failoverOpen && (
          <div className="mt-3 space-y-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <div
                onClick={() => patch({ failover_enabled: !config.failover_enabled })}
                className={`w-9 h-5 rounded-full transition-colors cursor-pointer ${config.failover_enabled ? 'bg-blue-600' : 'bg-gray-700'}`}
              >
                <div className={`w-4 h-4 bg-white rounded-full m-0.5 transition-transform ${config.failover_enabled ? 'translate-x-4' : ''}`} />
              </div>
              <span className="text-sm text-gray-300">
                {config.failover_enabled ? 'Failover enabled' : 'Failover disabled'}
              </span>
            </label>

            {config.failover_enabled && (
              <ProviderModelSelect
                provider={config.failover_provider || 'openai'}
                model={config.failover_model || ''}
                apiKey={config.failover_api_key}
                showApiKey
                onProviderChange={v => {
                  patch({ failover_provider: v, failover_model: MODELS[v][0] || '' });
                  setFailoverTestResult(null);
                }}
                onModelChange={v => patch({ failover_model: v })}
                onApiKeyChange={v => { patch({ failover_api_key: v }); setFailoverTestResult(null); }}
                onTest={handleFailoverTest}
                testing={failoverTesting}
                testResult={failoverTestResult}
                availableProviders={availableProviders}
              />
            )}
          </div>
        )}
      </div>

      {/* ── Per Extension Overrides ───────────────────────────────────── */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
        <SectionHeader
          title="Per Extension Overrides"
          subtitle={`${overrideEntries.length} override${overrideEntries.length !== 1 ? 's' : ''} active`}
          open={overridesOpen}
          onToggle={() => setOverridesOpen(o => !o)}
        />
        {overridesOpen && (
          <div className="mt-3 space-y-2">
            {overrideEntries.length === 0 && (
              <p className="text-xs text-gray-500">No per-extension overrides. All extensions use the default provider.</p>
            )}
            {overrideEntries.map(([extId, override]) => (
              <div key={extId} className="bg-gray-800 rounded-lg px-3 py-2">
                {editingExt === extId ? (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-gray-300">{extId}</p>
                    <input
 type="text"
 value={editExtModel}
 onChange={e => setEditExtModel(e.target.value)}
 placeholder="model name"
 className="field-chrome w-full px-2 py-1.5 border rounded-lg text-xs text-body focus:border-blue-500 focus:outline-none"
 />
                    <div className="flex gap-2">
                      <button
                        onClick={() => saveExtOverride(extId)}
                        className="px-2 py-1 bg-blue-600 hover:bg-blue-500 rounded text-xs text-white transition-colors"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => { setEditingExt(null); setEditExtModel(''); }}
                        className="px-2 py-1 bg-gray-700 hover:bg-gray-600 rounded text-xs text-body transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium text-gray-300">{extId}</p>
                      <p className="text-[11px] text-gray-500">{override.model}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => { setEditingExt(extId); setEditExtModel(override.model); }}
                        className="px-2 py-0.5 bg-gray-700 hover:bg-gray-600 rounded text-[11px] text-body transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => resetExtOverride(extId)}
                        className="px-2 py-0.5 bg-red-900/50 hover:bg-red-800/60 rounded text-[11px] text-red-400 transition-colors"
                      >
                        Reset
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Platform Usage This Month ──────────────────────────────────────────────── */}
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-4">
        <p className="text-sm font-medium text-body mb-3">Your Usage This Month</p>
        {usage ? (
          <div className="grid grid-cols-2 gap-2">
            <MetricCard label="Total Calls" value={usage.total_actions ?? usage.total_calls ?? 0} />
            <MetricCard label="Your LLM" value={usage.byollm_actions ?? 0} />
            <MetricCard label="Platform LLM" value={usage.platform_actions ?? 0} />
            <MetricCard label="Tokens In" value={usage.tokens_in ?? usage.total_tokens_in ?? 0} />
            <MetricCard label="Tokens Out" value={usage.tokens_out ?? usage.total_tokens_out ?? 0} />
          </div>
        ) : (
          <p className="text-xs text-gray-500">Usage data unavailable.</p>
        )}
      </div>

      {/* ── Save Button ──────────────────────────────────────────────── */}
      <button
        onClick={handleSave}
        disabled={saving || !dirty}
        className="w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-xl text-sm font-medium transition-colors"
      >
        {saving ? 'Saving…' : 'Save LLM Config'}
      </button>
    </div>
  );
}
