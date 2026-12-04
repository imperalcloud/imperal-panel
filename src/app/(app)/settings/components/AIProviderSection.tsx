'use client';
import { useState, useEffect, useCallback } from 'react';
import { useEvent } from '@/lib/use-events';

// ── Types ────────────────────────────────────────────────────────────────────

type Provider = 'anthropic' | 'openai' | 'google' | 'custom';

interface PurposeConfig {
  model: string;
  tool_choice?: 'auto' | 'required' | 'none';
}

interface LlmConfig {
  enabled: boolean;            // true = BYOLLM, false = platform default
  provider?: Provider;
  api_key?: string;
  model?: string;
  base_url?: string;           // custom provider only
  fallback?: 'platform' | 'error';
  thinking_mode?: 'auto' | 'off' | 'on';
  purpose?: {
    routing?: PurposeConfig;
    execution?: PurposeConfig;
    navigate?: PurposeConfig;
  };
  system_default?: { provider: Provider | ''; model: string };
}

interface UsageStats {
  total_actions: number;
  byollm_actions: number;
  platform_actions: number;
  tokens_in: number;
  tokens_out: number;
  month: string;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const PROVIDERS: { value: Provider; label: string }[] = [
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'openai',    label: 'OpenAI'    },
  { value: 'google',    label: 'Google'    },
  { value: 'custom',    label: 'Custom (OpenAI-compatible)' },
];

const MODELS: Record<Provider, string[]> = {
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
  google: [
    'gemini-2.5-pro',
    'gemini-2.5-flash',
  ],
  custom: [],
};

const DEFAULT_CONFIG: LlmConfig = {
  enabled: false,
  provider: undefined,
  api_key: '',
  model: undefined,
  base_url: '',
  fallback: 'platform',
  thinking_mode: 'auto',
  purpose: undefined,
};

const PURPOSE_LABELS: { key: 'routing' | 'execution' | 'navigate'; label: string; hint: string }[] = [
  { key: 'routing',   label: 'Routing',   hint: 'fast/cheap: classifies user intent'  },
  { key: 'execution', label: 'Execution', hint: 'accurate: runs extension tools'       },
  { key: 'navigate',  label: 'Navigate',  hint: 'conversational: general chat'         },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

function maskApiKey(key: string): string {
  if (!key || key.length < 8) return key;
  return key.slice(0, 4) + '•'.repeat(Math.min(key.length - 4, 20));
}

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  userId: string;
}

export default function AIProviderSection({ userId: _userId }: Props) {
  const [config, setConfig] = useState<LlmConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);

  const [testStatus, setTestStatus] = useState<'idle' | 'testing' | 'ok' | 'err'>('idle');
  const [testError, setTestError] = useState<string | null>(null);
  const [toolTestStatus, setToolTestStatus] = useState<'idle' | 'testing' | 'ok' | 'warn'>('idle');
  const [toolTestWarn, setToolTestWarn] = useState<string | null>(null);

  const [usage, setUsage] = useState<UsageStats | null>(null);
  const [usageLoading, setUsageLoading] = useState(true);

  // System default comes from the settings route's safe projection of the
  // admin config. Ordinary users must never call the admin-only route.
  const [sysDefault, setSysDefault] = useState<{ provider: string; model: string } | null>(null);

  // API key is write-only: server returns masked value, we track edits separately
  const [apiKeyFocused, setApiKeyFocused] = useState(false);
  const [apiKeyDirty, setApiKeyDirty] = useState(false);     // true = user typed a new key
  const [hasExistingKey, setHasExistingKey] = useState(false); // true = server has a saved key

  // Per-purpose model section open/closed
  const [purposeOpen, setPurposeOpen] = useState(false);
  // Track which purposes have custom models (vs "same as default")
  const [purposeCustom, setPurposeCustom] = useState<Record<string, boolean>>({
    routing: false, execution: false, navigate: false,
  });

  const showToast = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 2500);
  }, []);

  // Fetch LLM config
  const fetchConfig = useCallback(() => {
    fetch('/api/settings/llm')
      .then(r => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.json();
      })
      .then((data: LlmConfig) => {
        if (data.system_default?.provider || data.system_default?.model) {
          setSysDefault({
            provider: data.system_default.provider || '',
            model: data.system_default.model || '',
          });
        }
        setConfig({
          enabled:  data.enabled  ?? false,
          provider: data.provider,
          api_key:  '',  // Never store masked key, api_key is write-only
          model:    data.model,
          base_url: data.base_url ?? '',
          fallback: data.fallback ?? 'platform',
          thinking_mode: data.thinking_mode ?? 'auto',
          purpose:  data.purpose  ?? undefined,
        });
        setHasExistingKey(!!data.api_key);
        setApiKeyDirty(false);
        // Restore custom toggles from saved purpose config
        if (data.purpose) {
          setPurposeCustom({
            routing:   !!data.purpose.routing,
            execution: !!data.purpose.execution,
            navigate:  !!data.purpose.navigate,
          });
          setPurposeOpen(true);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Fetch usage stats
  const fetchUsage = useCallback(() => {
    fetch('/api/settings/llm/usage')
      .then(r => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.json();
      })
      .then((data: UsageStats) => setUsage(data))
      .catch(() => {})
      .finally(() => setUsageLoading(false));
  }, []);

  // Initial load
  useEffect(() => { fetchConfig(); }, [fetchConfig]);
  useEffect(() => { fetchUsage(); }, [fetchUsage]);

  // SSE: refresh config and usage when config changes from another source
  useEvent('config', useCallback(() => {
    fetchConfig();
    fetchUsage();
  }, [fetchConfig, fetchUsage]));

  const handleProviderChange = useCallback((provider: Provider) => {
    const defaultModel = MODELS[provider][0] ?? '';
    setConfig(c => ({ ...c, provider, model: defaultModel, api_key: '', base_url: '' }));
    setApiKeyDirty(false);
    setHasExistingKey(false);
    setTestStatus('idle');
    setToolTestStatus('idle');
  }, []);

  // Toggle whether a purpose uses a custom model
  const handlePurposeCustomToggle = useCallback((key: string, isCustom: boolean) => {
    setPurposeCustom(prev => ({ ...prev, [key]: isCustom }));
    if (!isCustom) {
      // Remove the custom model entry when reverting to "same as default"
      setConfig(prev => {
        const purpose = { ...(prev.purpose ?? {}) };
        delete purpose[key as keyof typeof purpose];
        return { ...prev, purpose: Object.keys(purpose).length > 0 ? purpose : undefined };
      });
    } else {
      // Set a default model for this purpose (same as main model)
      setConfig(prev => ({
        ...prev,
        purpose: {
          ...(prev.purpose ?? {}),
          [key]: { model: prev.model ?? '', tool_choice: 'auto' },
        },
      }));
    }
  }, []);

  const handlePurposeModelChange = useCallback((key: string, model: string) => {
    setConfig(prev => ({
      ...prev,
      purpose: {
        ...(prev.purpose ?? {}),
        [key]: { ...(prev.purpose?.[key as keyof typeof prev.purpose] ?? {}), model },
      },
    }));
  }, []);

  const handlePurposeToolChoiceChange = useCallback((key: string, tc: string) => {
    setConfig(prev => ({
      ...prev,
      purpose: {
        ...(prev.purpose ?? {}),
        [key]: { ...(prev.purpose?.[key as keyof typeof prev.purpose] ?? {}), tool_choice: tc },
      },
    }));
  }, []);

  const handleSave = useCallback(async () => {
    setSaving(true);
    try {
      // Build payload, strip purpose if all are "same as default"
      const payload: LlmConfig = { ...config };
      if (payload.purpose && Object.keys(payload.purpose).length === 0) {
        payload.purpose = undefined;
      }
      // API key is write-only: only send if user entered a new one
      if (!apiKeyDirty) {
        delete payload.api_key;
      }
      const res = await fetch('/api/settings/llm', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        showToast(err.error || 'Failed to save', 'err');
      } else {
        showToast('Saved');
      }
    } catch {
      showToast('Failed to save', 'err');
    }
    setSaving(false);
  }, [config, showToast]);

  const handleTestConnection = useCallback(async () => {
    if (!apiKeyDirty && !hasExistingKey) {
      setTestStatus('err');
      setTestError('Enter an API key first');
      return;
    }
    setTestStatus('testing');
    setTestError(null);
    try {
      // Send api_key only if user entered a new one; otherwise backend uses saved key
      const testPayload: any = {
        provider: config.provider,
        model:    config.model,
        base_url: config.base_url,
      };
      if (apiKeyDirty && config.api_key) {
        testPayload.api_key = config.api_key;
      }
      const res = await fetch('/api/settings/llm/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testPayload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setTestStatus('err');
        setTestError(err.error || 'Connection failed');
      } else {
        setTestStatus('ok');
      }
    } catch {
      setTestStatus('err');
      setTestError('Network error');
    }
  }, [config]);

  const handleTestTools = useCallback(async () => {
    if (!apiKeyDirty && !hasExistingKey) {
      setToolTestStatus('warn');
      setToolTestWarn('Enter an API key first');
      return;
    }
    setToolTestStatus('testing');
    setToolTestWarn(null);
    try {
      const testPayload: any = {
        provider: config.provider,
        model:    config.model,
        base_url: config.base_url,
      };
      if (apiKeyDirty && config.api_key) {
        testPayload.api_key = config.api_key;
      }
      const res = await fetch('/api/settings/llm/test-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(testPayload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setToolTestStatus('warn');
        setToolTestWarn(err.error || 'Model may not support tool use');
      } else {
        const data = await res.json();
        if (data.supported === false) {
          setToolTestStatus('warn');
          setToolTestWarn(data.message || 'This model does not support tool use');
        } else {
          setToolTestStatus('ok');
        }
      }
    } catch {
      setToolTestStatus('warn');
      setToolTestWarn('Could not verify tool support');
    }
  }, [config]);

  if (loading) {
    return (
      <section className="mb-8">
        <h2 className="text-sm font-medium text-gray-300 uppercase tracking-wider mb-4">AI Provider</h2>
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <div className="animate-spin w-4 h-4 border-2 border-gray-700 border-t-blue-500 rounded-full" />
            Loading...
          </div>
        </div>
      </section>
    );
  }

  const provider = config.provider ?? 'openai';
  const modelOptions = MODELS[provider] ?? [];
  const isCustomProvider = provider === 'custom';

  return (
    <section className="mb-8">
      <h2 className="text-sm font-medium text-gray-300 uppercase tracking-wider mb-4">AI Provider</h2>

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-5">

        {/* Toast */}
        {toast && (
          <div className={`px-3 py-2 rounded-lg text-xs font-medium ${
            toast.kind === 'ok'
              ? 'bg-green-900/50 text-green-300 border border-green-800/50'
              : 'bg-red-900/50 text-red-300 border border-red-800/50'
          }`}>
            {toast.msg}
          </div>
        )}

        {/* Platform Default option */}
        <label className="flex items-start gap-3 cursor-pointer group">
          <input
            type="radio"
            name="llm_mode"
            checked={!config.enabled}
            onChange={() => setConfig(prev => ({ ...prev, enabled: false }))}
            className="mt-0.5 accent-blue-500"
          />
          <div>
            <span className="text-sm text-gray-200">Use Platform Default</span>
            <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-blue-900/40 text-blue-300 border border-blue-800/50">
              recommended
            </span>
            <p className="text-xs text-gray-500 mt-0.5">
              Model: {sysDefault?.model || 'not configured'} (set by admin) &nbsp;·&nbsp; Cost: Extension Fee + LLM Fee per action
            </p>
          </div>
        </label>

        {/* BYOLLM option */}
        <label className="flex items-start gap-3 cursor-pointer group">
          <input
            type="radio"
            name="llm_mode"
            checked={config.enabled}
            onChange={() => setConfig(prev => ({ ...prev, enabled: true }))}
            className="mt-0.5 accent-blue-500"
          />
          <span className="text-sm text-gray-200">Bring Your Own LLM</span>
        </label>

        {/* BYOLLM config fields, only shown when enabled */}
        {config.enabled && (
          <div className="pl-6 space-y-4 border-l-2 border-gray-800 ml-1.5">

            {/* Provider */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">Provider</label>
              <select
                value={provider}
                onChange={e => handleProviderChange(e.target.value as Provider)}
                className="w-full sm:w-64 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-blue-500 transition-colors"
              >
                {PROVIDERS.map(p => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>

            {/* Custom base URL */}
            {isCustomProvider && (
              <div>
                <label className="block text-xs text-gray-400 mb-1">Base URL</label>
                <input
 type="url"
 value={config.base_url ?? ''}
 onChange={e => setConfig(prev => ({ ...prev, base_url: e.target.value }))}
 placeholder="https://api.example.com/v1"
 className="field-chrome w-full sm:w-96 border rounded-lg px-3 py-1.5 text-sm text-body focus:outline-none focus:border-blue-500 transition-colors font-mono"
 />
              </div>
            )}

            {/* API Key */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">
                API Key{isCustomProvider && <span className="text-gray-600 ml-1">(optional)</span>}
              </label>
              <div className="flex items-center gap-2">
                <input
 type={apiKeyFocused ? 'text' : 'password'}
 value={apiKeyFocused ? (config.api_key ?? '') : (config.api_key ? maskApiKey(config.api_key) : '')}
 onChange={e => {
 setConfig(prev => ({ ...prev, api_key: e.target.value }));
 setApiKeyDirty(true);
 setTestStatus('idle');
 }}
 onFocus={() => setApiKeyFocused(true)}
 onBlur={() => setApiKeyFocused(false)}
 placeholder={hasExistingKey && !apiKeyDirty ? 'Key saved (enter new to replace)' : isCustomProvider ? 'Optional' : 'sk-…'}
 className="field-chrome w-full sm:w-72 border rounded-lg px-3 py-1.5 text-sm text-body focus:outline-none focus:border-blue-500 transition-colors font-mono"
 />

                {/* Test Connection button */}
                <button
                  onClick={handleTestConnection}
                  disabled={testStatus === 'testing'}
                  className="px-3 py-1.5 text-xs rounded-lg border border-gray-700 text-gray-400 hover:border-blue-500 hover:text-blue-300 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {testStatus === 'testing' ? (
                    <span className="flex items-center gap-1">
                      <span className="animate-spin w-3 h-3 border border-gray-600 border-t-blue-400 rounded-full" />
                      Testing…
                    </span>
                  ) : 'Test'}
                </button>

                {/* Test status indicator */}
                {testStatus === 'ok' && (
                  <span className="text-green-400 text-xs flex items-center gap-1">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                    Valid
                  </span>
                )}
                {testStatus === 'err' && (
                  <span className="text-red-400 text-xs flex items-center gap-1">
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    {testError || 'Failed'}
                  </span>
                )}
              </div>
            </div>

            {/* Model */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">Model</label>
              {isCustomProvider ? (
                <input
 type="text"
 value={config.model ?? ''}
 onChange={e => setConfig(prev => ({ ...prev, model: e.target.value }))}
 placeholder="e.g. llama-3.3-70b-instruct"
 className="field-chrome w-full sm:w-64 border rounded-lg px-3 py-1.5 text-sm text-body focus:outline-none focus:border-blue-500 transition-colors font-mono"
 />
              ) : (
                <select
                  value={config.model ?? modelOptions[0] ?? ''}
                  onChange={e => setConfig(prev => ({ ...prev, model: e.target.value }))}
                  className="w-full sm:w-64 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-blue-500 transition-colors"
                >
                  {modelOptions.map(m => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              )}
            </div>

            {/* Thinking Mode */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">Thinking Mode</label>
              <select
                value={config.thinking_mode ?? 'auto'}
                onChange={e => setConfig(prev => ({ ...prev, thinking_mode: e.target.value as any }))}
                className="w-full sm:w-64 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="auto">Auto, platform decides</option>
                <option value="off">Off, disable thinking (recommended for BYOLLM)</option>
                <option value="on">On, enable extended thinking</option>
              </select>
              <p className="text-[11px] text-gray-600 mt-1">
                Some models (Nemotron, Qwen3) have a thinking mode that uses the token budget
                for internal reasoning. Disable it for reliable tool calls with BYOLLM.
              </p>
            </div>

            {/* Run Compatibility Test button */}
            <div className="flex items-center gap-3">
              <button
                onClick={handleTestTools}
                disabled={toolTestStatus === 'testing'}
                className="px-3 py-1.5 text-xs rounded-lg border border-gray-700 text-gray-400 hover:border-yellow-500/50 hover:text-yellow-300 transition-colors disabled:opacity-50"
              >
                {toolTestStatus === 'testing' ? (
                  <span className="flex items-center gap-1">
                    <span className="animate-spin w-3 h-3 border border-gray-600 border-t-yellow-400 rounded-full" />
                    Testing…
                  </span>
                ) : 'Run Compatibility Test'}
              </button>
              {toolTestStatus === 'ok' && (
                <span className="text-green-400 text-xs flex items-center gap-1">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  Tool use supported
                </span>
              )}
              {toolTestStatus === 'warn' && (
                <span className="text-yellow-400 text-xs flex items-center gap-1">
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                  </svg>
                  {toolTestWarn || 'May not support tool use'}
                </span>
              )}
            </div>

            {/* ── Per Purpose Models ─────────────────────────────────────── */}
            <div className="border border-gray-800 rounded-lg overflow-hidden">
              {/* Collapsible header */}
              <button
                type="button"
                onClick={() => setPurposeOpen(o => !o)}
                className="w-full flex items-center justify-between px-3 py-2.5 bg-app hover:bg-gray-800/60 transition-colors text-left"
              >
                <span className="text-xs font-medium text-gray-400">Per Purpose</span>
                <svg
                  className={`w-3.5 h-3.5 text-gray-500 transition-transform ${purposeOpen ? 'rotate-180' : ''}`}
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {purposeOpen && (
                <div className="px-3 py-3 space-y-3 bg-app/60">
                  <p className="text-[11px] text-gray-600 -mt-1">
                    Use different models per task type. Provider is always your selected provider above.
                  </p>
                  {PURPOSE_LABELS.map(({ key, label, hint }) => {
                    const isCustomPurpose = purposeCustom[key] ?? false;
                    // Models for the currently selected provider
                    const providerModels = MODELS[config.provider as Provider] || [];
                    const purposeIsCustomProvider = config.provider === 'custom';
                    const purposeModel = config.purpose?.[key]?.model ?? config.model ?? '';
                    const defaultModel = config.model ?? providerModels[0] ?? '';

                    return (
                      <div key={key} className="space-y-1.5">
                        {/* Purpose header row */}
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium text-gray-300 w-20">{label}</span>
                          <span className="text-[11px] text-gray-600">{hint}</span>
                        </div>
                        {/* Toggle row */}
                        <div className="flex items-center gap-3 pl-1">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name={`purpose_${key}`}
                              checked={!isCustomPurpose}
                              onChange={() => handlePurposeCustomToggle(key, false)}
                              className="accent-blue-500 w-3 h-3"
                            />
                            <span className="text-xs text-gray-400">Same as default</span>
                            {!isCustomPurpose && (
                              <span className="text-[11px] text-gray-600 font-mono">({defaultModel || '—'})</span>
                            )}
                          </label>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              name={`purpose_${key}`}
                              checked={isCustomPurpose}
                              onChange={() => handlePurposeCustomToggle(key, true)}
                              className="accent-blue-500 w-3 h-3"
                            />
                            <span className="text-xs text-gray-400">Custom model</span>
                          </label>
                        </div>
                        {/* Model picker, only when custom */}
                        {isCustomPurpose && (
                          <div className="pl-1">
                            {purposeIsCustomProvider ? (
                              <input
 type="text"
 value={purposeModel}
 onChange={e => handlePurposeModelChange(key, e.target.value)}
 placeholder="e.g. llama-3.3-70b-instruct"
 className="field-chrome w-full sm:w-64 border rounded-lg px-3 py-1.5 text-xs text-body focus:outline-none focus:border-blue-500 transition-colors font-mono"
 />
                            ) : (
                              <select
                                value={purposeModel}
                                onChange={e => handlePurposeModelChange(key, e.target.value)}
                                className="w-full sm:w-64 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-xs text-gray-200 focus:outline-none focus:border-blue-500 transition-colors"
                              >
                                {providerModels.map(m => (
                                  <option key={m} value={m}>{m}</option>
                                ))}
                              </select>
                            )}
                          </div>
                        )}
                        {/* Tool Choice per purpose */}
                        {isCustomPurpose && (
                          <div className="pl-1 mt-1">
                            <label className="block text-[11px] text-gray-500 mb-1">Tool Choice</label>
                            <select
                              value={config.purpose?.[key as keyof typeof config.purpose]?.tool_choice ?? 'auto'}
                              onChange={e => handlePurposeToolChoiceChange(key, e.target.value)}
                              className="w-full sm:w-48 bg-gray-800 border border-gray-700 rounded-lg px-2 py-1 text-xs text-gray-200 focus:outline-none focus:border-blue-500"
                            >
                              <option value="auto">Auto, model decides</option>
                              <option value="required">Required, must use tools</option>
                              <option value="none">None, text only, no tools</option>
                            </select>
                          </div>
                        )}
                        {/* Divider between rows (not after last) */}
                        {key !== 'navigate' && <div className="border-t border-gray-800/70 mt-2" />}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Separator */}
            <div className="border-t border-gray-800" />

            {/* Fallback policy */}
            <div>
              <span className="block text-xs text-gray-400 mb-2">If my LLM is unavailable:</span>
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="llm_fallback"
                    checked={config.fallback === 'platform'}
                    onChange={() => setConfig(prev => ({ ...prev, fallback: 'platform' }))}
                    className="accent-blue-500"
                  />
                  <span className="text-sm text-gray-300">Fall back to Platform</span>
                  <span className="text-xs text-gray-600">(LLM Fee applies)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="radio"
                    name="llm_fallback"
                    checked={config.fallback === 'error'}
                    onChange={() => setConfig(prev => ({ ...prev, fallback: 'error' }))}
                    className="accent-blue-500"
                  />
                  <span className="text-sm text-gray-300">Show error</span>
                  <span className="text-xs text-gray-600">(never use Platform LLM)</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Save button */}
        <div className="pt-1">
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>

        {/* Usage stats */}
        <div className="border-t border-gray-800 pt-4">
          <span className="text-xs font-medium text-gray-400 uppercase tracking-wider">Your Usage This Month</span>
          {usageLoading ? (
            <div className="mt-2 flex items-center gap-2 text-xs text-gray-600">
              <div className="animate-spin w-3 h-3 border border-gray-700 border-t-gray-500 rounded-full" />
              Loading…
            </div>
          ) : usage ? (
            <div className="mt-2 bg-gray-800/60 border border-gray-700/60 rounded-lg p-3 space-y-2">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-gray-900/60 rounded-md p-2">
                  <p className="text-gray-500 text-[10px] mb-0.5">Total Actions</p>
                  <p className="text-gray-200 font-medium tabular-nums">{usage.total_actions.toLocaleString()}</p>
                  <p className="text-gray-600 text-[9px] mt-0.5">All AI actions you performed</p>
                </div>
                <div className="bg-gray-900/60 rounded-md p-2">
                  <p className="text-gray-500 text-[10px] mb-0.5">Your LLM (BYOLLM)</p>
                  <p className="text-green-300 font-medium tabular-nums">{usage.byollm_actions.toLocaleString()}</p>
                  <p className="text-gray-600 text-[9px] mt-0.5">Actions using your own API key</p>
                </div>
                <div className="bg-gray-900/60 rounded-md p-2">
                  <p className="text-gray-500 text-[10px] mb-0.5">Platform LLM</p>
                  <p className="text-blue-300 font-medium tabular-nums">{usage.platform_actions.toLocaleString()}</p>
                  <p className="text-gray-600 text-[9px] mt-0.5">Actions using Imperal Cloud LLM</p>
                </div>
                <div className="bg-gray-900/60 rounded-md p-2">
                  <p className="text-gray-500 text-[10px] mb-0.5">Tokens Used</p>
                  <p className="text-gray-300 font-medium tabular-nums">{formatTokens(usage.tokens_in)} in / {formatTokens(usage.tokens_out)} out</p>
                  <p className="text-gray-600 text-[9px] mt-0.5">LLM input and output tokens consumed</p>
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs text-gray-600">No usage data available</p>
          )}
        </div>

      </div>
    </section>
  );
}
