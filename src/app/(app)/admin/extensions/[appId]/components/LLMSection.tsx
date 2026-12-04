'use client';
import { useState, useEffect } from 'react';

// ── Provider / model catalogue (mirrors LLMConfigTab) ────────────────────────

type ProviderKey = 'anthropic' | 'openai' | 'google' | 'custom';

const PROVIDERS: { value: ProviderKey; label: string }[] = [
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'openai',    label: 'OpenAI' },
  { value: 'google',    label: 'Google' },
  { value: 'custom',    label: 'Custom (OpenAI-compatible)' },
];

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
  google:  ['gemini-2.5-pro', 'gemini-2.5-flash'],
  custom:  [],
};

// ── Component ─────────────────────────────────────────────────────────────────

interface LLMOverride {
  provider?: string;
  model: string;
}

interface LLMConfig {
  provider?: ProviderKey;
  model?: string;
  extension_overrides?: Record<string, LLMOverride>;
  [key: string]: any;
}

export default function LLMSection({ appId }: { appId: string }) {
  const [loading, setLoading]     = useState(true);
  const [saving, setSaving]       = useState(false);
  const [saved, setSaved]         = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [fullConfig, setFullConfig] = useState<LLMConfig | null>(null);

  // Radio: 'default' | 'custom'
  const [mode, setMode] = useState<'default' | 'custom'>('default');

  // Custom selection
  const [provider, setProvider] = useState<ProviderKey>('anthropic');
  const [model,    setModel]    = useState<string>('claude-haiku-4-5-20251001');

  // Load config on mount
  useEffect(() => {
    fetch('/api/admin/llm/config')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((cfg: LLMConfig) => {
        setFullConfig(cfg);
        const override = cfg.extension_overrides?.[appId];
        if (override) {
          setMode('custom');
          const p = (override.provider || cfg.provider || 'anthropic') as ProviderKey;
          setProvider(p);
          setModel(override.model || MODELS[p][0] || '');
        } else {
          setMode('default');
          const p = (cfg.provider || 'anthropic') as ProviderKey;
          setProvider(p);
          setModel(MODELS[p][0] || '');
        }
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [appId]);

  // When provider changes, reset model to first known
  const handleProviderChange = (p: ProviderKey) => {
    setProvider(p);
    setModel(MODELS[p][0] || '');
  };

  const handleSave = async () => {
    if (!fullConfig) return;
    setSaving(true);
    setError(null);
    try {
      const overrides: Record<string, LLMOverride> = {
        ...(fullConfig.extension_overrides || {}),
      };
      if (mode === 'custom') {
        overrides[appId] = { provider, model };
      } else {
        delete overrides[appId];
      }
      const payload = { ...fullConfig, extension_overrides: overrides };

      const res = await fetch('/api/admin/llm/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${res.status}`);
      }
      // Update local copy so subsequent saves are consistent
      setFullConfig(payload);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e: any) {
      setError(e.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  const defaultLabel = fullConfig?.model
    ? `Use system default (${fullConfig.model})`
    : 'Use system default';

  const knownModels = MODELS[provider] || [];

  return (
    <div className="bg-gray-900 rounded-xl border border-gray-800 p-5 mt-4">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-body">LLM Provider Override</h2>
        <button
          onClick={handleSave}
          disabled={saving || loading}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all disabled:opacity-50 ${
            saved
              ? 'bg-green-900/30 text-green-400 border border-green-800/40'
              : 'bg-blue-600 hover:bg-blue-500 text-white'
          }`}
        >
          {saved ? 'Saved' : saving ? 'Saving...' : 'Save'}
        </button>
      </div>

      {loading && (
        <div className="space-y-2">
          {[1, 2].map(i => (
            <div key={i} className="h-4 bg-gray-800 rounded animate-pulse" />
          ))}
        </div>
      )}

      {!loading && (
        <div className="space-y-3">
          {/* Radio: default */}
          <label className="flex items-center gap-2.5 cursor-pointer group">
            <input
              type="radio"
              name={`llm-mode-${appId}`}
              value="default"
              checked={mode === 'default'}
              onChange={() => setMode('default')}
              className="accent-blue-500 w-3.5 h-3.5"
            />
            <span className="text-sm text-gray-300 group-hover:text-body transition-colors">
              {defaultLabel}
            </span>
          </label>

          {/* Radio: custom */}
          <label className="flex items-center gap-2.5 cursor-pointer group">
            <input
              type="radio"
              name={`llm-mode-${appId}`}
              value="custom"
              checked={mode === 'custom'}
              onChange={() => setMode('custom')}
              className="accent-blue-500 w-3.5 h-3.5"
            />
            <span className="text-sm text-gray-300 group-hover:text-body transition-colors">
              Custom model
            </span>
          </label>

          {/* Custom options */}
          {mode === 'custom' && (
            <div className="ml-6 mt-2 grid grid-cols-2 gap-3">
              {/* Provider */}
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Provider</label>
                <select
                  value={provider}
                  onChange={e => handleProviderChange(e.target.value as ProviderKey)}
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-body text-sm focus:outline-none focus:border-blue-500"
                >
                  {PROVIDERS.map(p => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>

              {/* Model */}
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Model</label>
                {provider === 'custom' ? (
                  <input
 type="text"
 value={model}
 onChange={e => setModel(e.target.value)}
 placeholder="e.g. mistral-7b-instruct"
 className="field-chrome w-full px-3 py-2 border rounded-lg text-body text-sm focus:outline-none focus:border-blue-500"
 />
                ) : (
                  <select
                    value={model}
                    onChange={e => setModel(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-body text-sm focus:outline-none focus:border-blue-500"
                  >
                    {knownModels.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <p className="text-xs text-red-400 mt-1">{error}</p>
          )}
        </div>
      )}
    </div>
  );
}
