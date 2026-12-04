'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  KeyRound,
  Layers,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { ActionProgress, Field, InlineError, Skeleton } from '@imperal/ui-kit';
import { useToast } from '@/components/ui/Toast';
import {
  BYOLLM_PROVIDERS,
  PROVIDER_BY_ID,
  REASONING_EFFORT_OPTIONS,
  SLOT_DEFINITIONS,
  defaultByollmConfig,
  describeTestError,
  normalizeByollmConfig,
  type AnswerCheckerMode,
  type ByollmCatalogModel,
  type ByollmConfig,
  type ByollmModelsResponse,
  type ByollmProviderId,
  type ByollmTestResponse,
  type ByollmUsageStats,
  type FallbackMode,
  type ReasoningEffort,
} from './byollm/byollmMeta';
import { ModelPicker } from './byollm/ModelPicker';
import { ProviderConnectPanel } from './byollm/ProviderConnectPanel';

type SubTab = 'providers' | 'models' | 'fallback';

interface AIProviderSectionProps {
  userId?: string;
}

export default function AIProviderSection({ userId: _userId }: AIProviderSectionProps) {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [config, setConfig] = useState<ByollmConfig>(defaultByollmConfig);
  const [usage, setUsage] = useState<ByollmUsageStats | null>(null);
  const [activeTab, setActiveTab] = useState<SubTab>('providers');

  // Live model catalog cached by provider (plus combined list)
  const [catalogModels, setCatalogModels] = useState<ByollmCatalogModel[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  // Mutations
  const [savingToggle, setSavingToggle] = useState(false);
  const [savingModels, setSavingModels] = useState(false);
  const [savingFallback, setSavingFallback] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Answer checker structured-output verification state
  const [verifyingChecker, setVerifyingChecker] = useState(false);
  const [checkerVerifyNote, setCheckerVerifyNote] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const connectedProviders = useMemo<string[]>(() => {
    return Object.entries(config.providers || {})
      .filter(([, st]) => st?.has_key)
      .map(([pid]) => pid);
  }, [config.providers]);

  const loadCatalog = useCallback(
    async (providersToLoad: string[], forceRefresh = false) => {
      if (providersToLoad.length === 0) {
        setCatalogModels([]);
        return;
      }
      setLoadingCatalog(true);
      try {
        const results = await Promise.all(
          providersToLoad.map(async (provider) => {
            const qs = new URLSearchParams({ provider });
            if (forceRefresh) qs.set('refresh', '1');
            const res = await fetch(`/api/settings/llm/models?${qs.toString()}`, {
              cache: 'no-store',
            });
            if (!res.ok) return [] as ByollmCatalogModel[];
            const data = (await res.json().catch(() => ({}))) as ByollmModelsResponse;
            return Array.isArray(data.models) ? data.models : [];
          }),
        );
        const merged: ByollmCatalogModel[] = [];
        const seen = new Set<string>();
        for (const list of results) {
          for (const m of list) {
            const key = `${m.provider}::${m.id}`;
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(m);
            }
          }
        }
        setCatalogModels(merged);
      } catch {
        // Non-fatal: user can still type a custom model ID or retry refresh
      } finally {
        setLoadingCatalog(false);
      }
    },
    [],
  );

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [cfgRes, usageRes] = await Promise.all([
        fetch('/api/settings/llm', { cache: 'no-store' }),
        fetch('/api/settings/llm/usage', { cache: 'no-store' }).catch(() => null),
      ]);

      if (!cfgRes.ok) {
        const err = await cfgRes.json().catch(() => ({}));
        throw new Error(
          typeof err?.detail === 'string'
            ? err.detail
            : err?.error || `Failed to load AI provider settings (${cfgRes.status})`,
        );
      }

      const rawCfg = (await cfgRes.json()) as Partial<ByollmConfig>;
      const normalized = normalizeByollmConfig(rawCfg);
      setConfig(normalized);

      if (usageRes && usageRes.ok) {
        const u = (await usageRes.json().catch(() => null)) as ByollmUsageStats | null;
        if (u) setUsage(u);
      }

      const connected = Object.entries(normalized.providers)
        .filter(([, st]) => st?.has_key)
        .map(([pid]) => pid);
      if (connected.length > 0) {
        void loadCatalog(connected, false);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load AI settings.');
    } finally {
      setLoading(false);
    }
  }, [loadCatalog]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  // Show toast when returning from OpenRouter OAuth callback
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('byollm') === 'connected') {
      const count = params.get('models');
      toast(
        count && Number(count) > 0
          ? `OpenRouter connected (${count} compatible models ready).`
          : 'OpenRouter connected and saved to your Vault.',
        'success',
      );
      params.delete('byollm');
      params.delete('models');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, [toast]);

  const handleProviderUpdated = useCallback(
    (next: ByollmConfig, refreshProvider?: string) => {
      const normalized = normalizeByollmConfig(next);
      setConfig(normalized);
      const connected = Object.entries(normalized.providers)
        .filter(([, st]) => st?.has_key)
        .map(([pid]) => pid);
      if (refreshProvider) {
        void loadCatalog(connected, true);
      } else {
        void loadCatalog(connected, false);
      }
    },
    [loadCatalog],
  );

  const handleToggleEnabled = async (nextEnabled: boolean) => {
    setSaveError(null);
    if (nextEnabled && connectedProviders.length === 0) {
      setSaveError('Connect at least one AI provider first before enabling BYOLLM.');
      setActiveTab('providers');
      return;
    }
    setSavingToggle(true);
    try {
      const res = await fetch('/api/settings/llm', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.detail === 'string'
            ? data.detail
            : data?.detail?.message || data?.error || `Failed to update mode (${res.status})`,
        );
      }
      setConfig(normalizeByollmConfig(data as Partial<ByollmConfig>));
      toast(
        nextEnabled
          ? 'BYOLLM enabled for your account across all surfaces.'
          : 'Switched back to Imperal Cloud default models.',
        'success',
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to switch AI mode.');
    } finally {
      setSavingToggle(false);
    }
  };

  const updateSlot = (
    slotKey: 'main_model' | 'fast_model' | 'reasoning_model',
    patch: Partial<{ provider: string; model: string; reasoning_effort: ReasoningEffort }>,
  ) => {
    setSaveError(null);
    setConfig((prev) => ({
      ...prev,
      models: {
        ...prev.models,
        [slotKey]: {
          ...prev.models[slotKey],
          ...patch,
        },
      },
    }));
  };

  const updateAnswerChecker = (
    patch: Partial<{
      mode: AnswerCheckerMode;
      provider: string;
      model: string;
      reasoning_effort: ReasoningEffort;
      verified_structured_output: boolean;
    }>,
  ) => {
    setSaveError(null);
    setCheckerVerifyNote(null);
    setConfig((prev) => ({
      ...prev,
      models: {
        ...prev.models,
        answer_checker: {
          ...prev.models.answer_checker,
          ...patch,
        },
      },
    }));
  };

  const handleVerifyAnswerChecker = async () => {
    const ac = config.models.answer_checker;
    if (!ac.provider || !ac.model) {
      setCheckerVerifyNote({
        ok: false,
        message: 'Select a provider and model for Answer Checker first.',
      });
      return;
    }
    setVerifyingChecker(true);
    setCheckerVerifyNote(null);
    setSaveError(null);
    try {
      const res = await fetch('/api/settings/llm/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: ac.provider,
          model: ac.model,
          check_structured_output: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as ByollmTestResponse;
      if (!res.ok || !data.ok) {
        setCheckerVerifyNote({
          ok: false,
          message: describeTestError(data),
        });
        updateAnswerChecker({ verified_structured_output: false });
        return;
      }
      if (data.structured_output_ok === false) {
        setCheckerVerifyNote({
          ok: false,
          message:
            'This model did not pass structured JSON output verification. Pick a model with JSON/Schema support or keep Platform default.',
        });
        updateAnswerChecker({ verified_structured_output: false });
        return;
      }
      setConfig((prev) => ({
        ...prev,
        models: {
          ...prev.models,
          answer_checker: {
            ...prev.models.answer_checker,
            verified_structured_output: true,
          },
        },
      }));
      setCheckerVerifyNote({
        ok: true,
        message: `Structured output verified (${data.latency_ms ?? 0} ms). Ready to save.`,
      });
    } catch (err) {
      setCheckerVerifyNote({
        ok: false,
        message: err instanceof Error ? err.message : 'Verification request failed.',
      });
    } finally {
      setVerifyingChecker(false);
    }
  };

  const handleSaveModels = async () => {
    setSaveError(null);

    const ac = config.models.answer_checker;
    if (ac.mode === 'custom') {
      if (!ac.provider || !ac.model) {
        setSaveError('Select a provider and model for Custom Answer Checker, or switch it back to Platform default.');
        return;
      }
      // Check if catalog already certifies structured output or live verification passed
      const matchedCatalog = catalogModels.find(
        (m) => m.provider === ac.provider && m.id === ac.model,
      );
      const catalogSupports = matchedCatalog?.supports_structured_output === true;
      if (!ac.verified_structured_output && !catalogSupports) {
        setSaveError(
          'Custom Answer Checker requires structured JSON output support. Click "Verify structured output" before saving.',
        );
        return;
      }
    }

    setSavingModels(true);
    try {
      const res = await fetch('/api/settings/llm', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: config.enabled,
          fallback_mode: config.fallback_mode,
          models: config.models,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          typeof data?.detail === 'string'
            ? data.detail
            : data?.detail?.message || data?.error || `Failed to save model routing (${res.status})`;
        throw new Error(msg);
      }
      setConfig(normalizeByollmConfig(data as Partial<ByollmConfig>));
      toast('Model routing saved and synced across your account.', 'success');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save model slots.');
    } finally {
      setSavingModels(false);
    }
  };

  const handleSelectFallback = async (mode: FallbackMode) => {
    setSaveError(null);
    setSavingFallback(true);
    try {
      const res = await fetch('/api/settings/llm', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fallback_mode: mode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.detail === 'string'
            ? data.detail
            : data?.detail?.message || data?.error || `Failed to update fallback policy (${res.status})`,
        );
      }
      setConfig(normalizeByollmConfig(data as Partial<ByollmConfig>));
      toast(
        mode === 'platform'
          ? 'Fallback set to Imperal Cloud (recommended default).'
          : 'Strict error mode enabled — requests will never fall back to platform models.',
        'success',
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save fallback mode.');
    } finally {
      setSavingFallback(false);
    }
  };

  const handleResetAll = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setResetting(true);
    setSaveError(null);
    try {
      const res = await fetch('/api/settings/llm', { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data?.detail === 'string'
            ? data.detail
            : data?.error || `Reset failed (${res.status})`,
        );
      }
      const nextCfg = normalizeByollmConfig(
        (data?.config as Partial<ByollmConfig> | undefined) ?? defaultByollmConfig(),
      );
      setConfig(nextCfg);
      setCatalogModels([]);
      setConfirmReset(false);
      toast('All BYOLLM keys removed from Vault and settings reset to Imperal Cloud.', 'info');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to reset BYOLLM settings.');
    } finally {
      setResetting(false);
    }
  };

  const configuredSlotsCount = useMemo(() => {
    let n = 0;
    if (config.models.main_model.provider && config.models.main_model.model) n += 1;
    if (config.models.fast_model.provider && config.models.fast_model.model) n += 1;
    if (config.models.reasoning_model.provider && config.models.reasoning_model.model) n += 1;
    if (
      config.models.answer_checker.mode === 'custom' &&
      config.models.answer_checker.provider &&
      config.models.answer_checker.model
    ) {
      n += 1;
    }
    return n;
  }, [config.models]);

  if (loading) {
    return (
      <section className="mb-8" aria-label="AI Provider">
        <h2 className="text-sm font-medium text-[var(--imp-color-text-muted)] uppercase tracking-wider mb-4">
          AI Provider (BYOLLM)
        </h2>
        <div className="space-y-3 rounded-xl border border-[var(--imp-color-border)] bg-[var(--imp-color-surface)] p-4">
          <Skeleton height="24px" width="45%" />
          <Skeleton height="64px" width="100%" />
          <Skeleton height="44px" width="100%" />
        </div>
      </section>
    );
  }

  return (
    <section className="mb-8" aria-label="AI Provider">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-medium text-[var(--imp-color-text-muted)] uppercase tracking-wider">
            AI Provider (BYOLLM)
          </h2>
          <p className="text-xs text-[var(--imp-color-text-subtle)] mt-0.5">
            Use Imperal Cloud models or connect your own API keys stored securely in your personal Vault.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadInitial()}
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--imp-color-border)] px-3 py-1.5 text-xs text-[var(--imp-color-text-muted)] hover:text-[var(--imp-color-text)] transition-colors"
          title="Reload BYOLLM settings"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <div className="space-y-5 rounded-xl border border-[var(--imp-color-border)] bg-[var(--imp-color-surface)] p-4 sm:p-5">
        {loadError && <InlineError>{loadError}</InlineError>}
        {saveError && <InlineError>{saveError}</InlineError>}

        {/* Top Engine Mode Switcher */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={savingToggle}
            onClick={() => void handleToggleEnabled(false)}
            className={`min-h-[68px] text-left rounded-xl border p-3.5 transition-all ${
              !config.enabled
                ? 'border-[var(--imp-color-primary)] bg-[var(--imp-color-primary-subtle,rgba(59,130,246,0.1))] ring-1 ring-[var(--imp-color-primary)]/30'
                : 'border-[var(--imp-color-border)] bg-[var(--imp-color-surface-2,rgba(255,255,255,0.02))] hover:border-[var(--imp-color-border-strong,rgba(255,255,255,0.2))]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--imp-color-text)]">
                <Sparkles className="h-4 w-4 text-[var(--imp-color-primary)]" />
                Imperal Cloud
              </span>
              {!config.enabled && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                  Active
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--imp-color-text-muted)]">
              Managed platform models with zero setup and automatic reliability.
            </p>
          </button>

          <button
            type="button"
            disabled={savingToggle}
            onClick={() => void handleToggleEnabled(true)}
            className={`min-h-[68px] text-left rounded-xl border p-3.5 transition-all ${
              config.enabled
                ? 'border-[var(--imp-color-primary)] bg-[var(--imp-color-primary-subtle,rgba(59,130,246,0.1))] ring-1 ring-[var(--imp-color-primary)]/30'
                : 'border-[var(--imp-color-border)] bg-[var(--imp-color-surface-2,rgba(255,255,255,0.02))] hover:border-[var(--imp-color-border-strong,rgba(255,255,255,0.2))]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--imp-color-text)]">
                <KeyRound className="h-4 w-4 text-[var(--imp-color-primary)]" />
                Bring Your Own LLM
              </span>
              {config.enabled && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                  Active
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--imp-color-text-muted)]">
              Route requests through your own providers. Synced across Panel, Desktop, Terminal &amp; Telegram.
            </p>
          </button>
        </div>

        {savingToggle && <ActionProgress label="Updating active AI engine mode…" />}

        {/* Compact Status & Monthly Usage Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-lg border border-[var(--imp-color-border)] bg-[var(--imp-color-surface-2,rgba(255,255,255,0.02))] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--imp-color-text-subtle)]">
              Providers
            </div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--imp-color-text)]">
              {connectedProviders.length} connected
            </div>
          </div>

          <div className="rounded-lg border border-[var(--imp-color-border)] bg-[var(--imp-color-surface-2,rgba(255,255,255,0.02))] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--imp-color-text-subtle)]">
              Model slots
            </div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--imp-color-text)]">
              {configuredSlotsCount} / 4 set
            </div>
          </div>

          <div className="rounded-lg border border-[var(--imp-color-border)] bg-[var(--imp-color-surface-2,rgba(255,255,255,0.02))] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--imp-color-text-subtle)]">
              Fallback
            </div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--imp-color-text)]">
              {config.fallback_mode === 'error' ? 'Strict error' : 'Imperal Cloud'}
            </div>
          </div>

          <div className="rounded-lg border border-[var(--imp-color-border)] bg-[var(--imp-color-surface-2,rgba(255,255,255,0.02))] px-3 py-2">
            <div className="text-[10px] uppercase tracking-wider text-[var(--imp-color-text-subtle)]">
              Month calls
            </div>
            <div className="mt-0.5 text-sm font-semibold text-[var(--imp-color-text)]">
              {usage ? `${usage.byollm_actions} BYO / ${usage.platform_actions} Cloud` : '—'}
            </div>
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div
          role="tablist"
          aria-label="BYOLLM settings sections"
          className="flex flex-wrap gap-1.5 border-b border-[var(--imp-color-border)] pb-3"
        >
          {(
            [
              {
                id: 'providers' as const,
                label: 'Providers',
                badge: connectedProviders.length > 0 ? String(connectedProviders.length) : undefined,
                icon: KeyRound,
              },
              {
                id: 'models' as const,
                label: 'Models & Reasoning',
                badge: configuredSlotsCount > 0 ? `${configuredSlotsCount}` : undefined,
                icon: Layers,
              },
              {
                id: 'fallback' as const,
                label: 'Fallback & Vault',
                icon: Shield,
              },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[44px] inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--imp-color-primary)] text-white'
                    : 'text-[var(--imp-color-text-muted)] hover:text-[var(--imp-color-text)] hover:bg-[var(--imp-color-surface-2,rgba(255,255,255,0.04))]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {'badge' in t && t.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      active ? 'bg-white/20 text-white' : 'bg-[var(--imp-color-surface-2,rgba(255,255,255,0.08))] text-[var(--imp-color-text)]'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* TAB 1: PROVIDERS */}
        {activeTab === 'providers' && (
          <ProviderConnectPanel
            config={config}
            onConfigUpdated={handleProviderUpdated}
          />
        )}

        {/* TAB 2: MODELS & REASONING */}
        {activeTab === 'models' && (
          <div className="space-y-4">
            {connectedProviders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--imp-color-border)] p-5 text-center space-y-2.5">
                <Cpu className="h-6 w-6 text-[var(--imp-color-text-subtle)] mx-auto" />
                <div className="text-sm font-medium text-[var(--imp-color-text)]">
                  Connect a provider to choose your models
                </div>
                <p className="text-xs text-[var(--imp-color-text-muted)] max-w-md mx-auto">
                  Connect OpenRouter with 1-click OAuth or add an API key from Anthropic, OpenAI, Google, Groq, Qwen, Kimi, Zhipu, or a custom HTTPS endpoint.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('providers')}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-[var(--imp-color-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Go to Providers
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--imp-color-text-muted)]">
                  <span>
                    Catalog loaded from your connected providers ({connectedProviders.map((p) => PROVIDER_BY_ID[p as ByollmProviderId]?.shortLabel ?? p).join(', ')}).
                  </span>
                  <button
                    type="button"
                    disabled={loadingCatalog}
                    onClick={() => void loadCatalog(connectedProviders, true)}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--imp-color-border)] px-3 py-1.5 text-xs text-[var(--imp-color-text)] hover:bg-[var(--imp-color-surface-2,rgba(255,255,255,0.04))] disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingCatalog ? 'animate-spin' : ''}`} />
                    Refresh models
                  </button>
                </div>

                {/* Standard 3 Slots: main_model, fast_model, reasoning_model */}
                <div className="space-y-3.5">
                  {SLOT_DEFINITIONS.filter((s) => s.key !== 'answer_checker').map((slotDef) => {
                    const key = slotDef.key as 'main_model' | 'fast_model' | 'reasoning_model';
                    const slotVal = config.models[key];
                    return (
                      <div
                        key={slotDef.key}
                        className="rounded-xl border border-[var(--imp-color-border)] bg-[var(--imp-color-surface-2,rgba(255,255,255,0.02))] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-[var(--imp-color-text)]">
                                {slotDef.title}
                              </span>
                              <span className="rounded bg-[var(--imp-color-surface)] border border-[var(--imp-color-border)] px-1.5 py-0.5 text-[10px] text-[var(--imp-color-text-subtle)]">
                                {slotDef.minContextHint}
                              </span>
                            </div>
                            <p className="text-xs text-[var(--imp-color-text-muted)] mt-0.5">
                              {slotDef.description}
                            </p>
                          </div>
                          {slotVal.model && (
                            <button
                              type="button"
                              onClick={() => updateSlot(key, { provider: '', model: '' })}
                              className="min-h-[44px] px-2 text-xs text-[var(--imp-color-text-subtle)] hover:text-[var(--imp-color-text)]"
                            >
                              Use default
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-[1fr_180px] gap-3 items-start">
                          <Field label="Model" controlId={`byollm-slot-${key}`}>
                            {({ id }) => (
                              <ModelPicker
                                id={id}
                                label={slotDef.title}
                                provider={slotVal.provider}
                                model={slotVal.model}
                                models={catalogModels}
                                connectedProviders={connectedProviders}
                                loading={loadingCatalog}
                                onChange={(provider, model) => updateSlot(key, { provider, model })}
                                onRefresh={() => void loadCatalog(connectedProviders, true)}
                              />
                            )}
                          </Field>

                          <Field
                            label="Reasoning effort"
                            controlId={`byollm-effort-${key}`}
                            description="Controls thinking depth"
                          >
                            {({ id }) => (
                              <div className="relative">
                                <SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--imp-color-text-subtle)]" />
                                <select
                                  id={id}
                                  value={slotVal.reasoning_effort || 'auto'}
                                  onChange={(e) =>
                                    updateSlot(key, {
                                      reasoning_effort: e.target.value as ReasoningEffort,
                                    })
                                  }
                                  className="w-full min-h-[44px] rounded-lg border border-[var(--imp-color-border)] bg-[var(--imp-color-surface)] pl-9 pr-3 text-xs text-[var(--imp-color-text)] focus:border-[var(--imp-color-primary)] focus:outline-none"
                                >
                                  {REASONING_EFFORT_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            )}
                          </Field>
                        </div>
                      </div>
                    );
                  })}

                  {/* Slot 4: Answer Checker (Platform default vs Custom with Structured Output Floor) */}
                  <div className="rounded-xl border border-[var(--imp-color-border)] bg-[var(--imp-color-surface-2,rgba(255,255,255,0.02))] p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--imp-color-text)]">
                            Answer Checker
                          </span>
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                            Quality check
                          </span>
                        </div>
                        <p className="text-xs text-[var(--imp-color-text-muted)] mt-0.5">
                          Checks tool responses and structured formatting before delivering final answers.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => updateAnswerChecker({ mode: 'platform' })}
                        className={`min-h-[56px] text-left rounded-lg border px-3 py-2.5 transition-colors ${
                          config.models.answer_checker.mode === 'platform'
                            ? 'border-[var(--imp-color-primary)] bg-[var(--imp-color-primary-subtle,rgba(59,130,246,0.1))]'
                            : 'border-[var(--imp-color-border)] bg-[var(--imp-color-surface)]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[var(--imp-color-text)]">
                          Platform default (Recommended)
                        </div>
                        <div className="text-[11px] text-[var(--imp-color-text-muted)] mt-0.5">
                          Guaranteed JSON schema reliability at minimal cost.
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => updateAnswerChecker({ mode: 'custom' })}
                        className={`min-h-[56px] text-left rounded-lg border px-3 py-2.5 transition-colors ${
                          config.models.answer_checker.mode === 'custom'
                            ? 'border-[var(--imp-color-primary)] bg-[var(--imp-color-primary-subtle,rgba(59,130,246,0.1))]'
                            : 'border-[var(--imp-color-border)] bg-[var(--imp-color-surface)]'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[var(--imp-color-text)]">
                          Custom model
                        </div>
                        <div className="text-[11px] text-[var(--imp-color-text-muted)] mt-0.5">
                          Requires verified structured JSON output support.
                        </div>
                      </button>
                    </div>

                    {config.models.answer_checker.mode === 'custom' && (
                      <div className="space-y-3 pt-1">
                        <div className="grid grid-cols-1 md:grid-cols-[1fr_180px] gap-3 items-start">
                          <Field
                            label="Checker model (structured JSON required)"
                            controlId="byollm-slot-answer-checker"
                          >
                            {({ id }) => (
                              <ModelPicker
                                id={id}
                                label="Answer Checker"
                                provider={config.models.answer_checker.provider}
                                model={config.models.answer_checker.model}
                                models={catalogModels}
                                connectedProviders={connectedProviders}
                                loading={loadingCatalog}
                                requiresStructured
                                onChange={(provider, model) =>
                                  updateAnswerChecker({
                                    provider,
                                    model,
                                    verified_structured_output: false,
                                  })
                                }
                                onRefresh={() => void loadCatalog(connectedProviders, true)}
                              />
                            )}
                          </Field>

                          <Field label="Reasoning effort" controlId="byollm-effort-checker">
                            {({ id }) => (
                              <select
                                id={id}
                                value={config.models.answer_checker.reasoning_effort || 'auto'}
                                onChange={(e) =>
                                  updateAnswerChecker({
                                    reasoning_effort: e.target.value as ReasoningEffort,
                                  })
                                }
                                className="w-full min-h-[44px] rounded-lg border border-[var(--imp-color-border)] bg-[var(--imp-color-surface)] px-3 text-xs text-[var(--imp-color-text)] focus:border-[var(--imp-color-primary)] focus:outline-none"
                              >
                                {REASONING_EFFORT_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </Field>
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            disabled={
                              verifyingChecker ||
                              !config.models.answer_checker.provider ||
                              !config.models.answer_checker.model
                            }
                            onClick={() => void handleVerifyAnswerChecker()}
                            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--imp-color-border)] bg-[var(--imp-color-surface)] px-3.5 py-2 text-xs font-medium text-[var(--imp-color-text)] hover:border-[var(--imp-color-primary)] disabled:opacity-50"
                          >
                            <ShieldCheck className="h-3.5 w-3.5 text-[var(--imp-color-primary)]" />
                            {verifyingChecker ? 'Verifying JSON output…' : 'Verify structured output'}
                          </button>

                          {config.models.answer_checker.verified_structured_output && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                              <CheckCircle2 className="h-4 w-4" />
                              Structured JSON verified
                            </span>
                          )}
                        </div>

                        {verifyingChecker && (
                          <ActionProgress label="Testing model structured JSON output compliance…" />
                        )}

                        {checkerVerifyNote && (
                          <div
                            className={`rounded-lg border px-3 py-2 text-xs ${
                              checkerVerifyNote.ok
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                : 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                            }`}
                          >
                            {checkerVerifyNote.message}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {savingModels && <ActionProgress label="Saving model routing to your account…" />}

                <div className="flex items-center justify-end pt-1">
                  <button
                    type="button"
                    disabled={savingModels}
                    onClick={() => void handleSaveModels()}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-lg bg-[var(--imp-color-primary)] px-5 py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {savingModels ? 'Saving…' : 'Save model routing'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 3: FALLBACK & VAULT */}
        {activeTab === 'fallback' && (
          <div className="space-y-4">
            <div className="space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--imp-color-text-muted)]">
                Error &amp; Outage Fallback Policy
              </div>
              <p className="text-xs text-[var(--imp-color-text-subtle)]">
                Choose what happens if your connected provider returns a rate limit, billing error, or outage.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  disabled={savingFallback}
                  onClick={() => void handleSelectFallback('platform')}
                  className={`min-h-[84px] text-left rounded-xl border p-4 transition-all ${
                    config.fallback_mode === 'platform'
                      ? 'border-[var(--imp-color-primary)] bg-[var(--imp-color-primary-subtle,rgba(59,130,246,0.1))] ring-1 ring-[var(--imp-color-primary)]/30'
                      : 'border-[var(--imp-color-border)] bg-[var(--imp-color-surface-2,rgba(255,255,255,0.02))]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--imp-color-text)]">
                      <ShieldCheck className="h-4 w-4 text-emerald-400" />
                      Imperal Cloud Fallback
                    </span>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                      Default
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--imp-color-text-muted)]">
                    Automatically falls back to Imperal Cloud models if your provider fails so tasks stay uninterrupted.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={savingFallback}
                  onClick={() => void handleSelectFallback('error')}
                  className={`min-h-[84px] text-left rounded-xl border p-4 transition-all ${
                    config.fallback_mode === 'error'
                      ? 'border-amber-500/60 bg-amber-500/10 ring-1 ring-amber-500/30'
                      : 'border-[var(--imp-color-border)] bg-[var(--imp-color-surface-2,rgba(255,255,255,0.02))]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--imp-color-text)]">
                      <ShieldAlert className="h-4 w-4 text-amber-400" />
                      Strict Error (No Fallback)
                    </span>
                    {config.fallback_mode === 'error' && (
                      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-[var(--imp-color-text-muted)]">
                    Stop immediately with a clear error explanation if your provider fails. Never falls back to Imperal Cloud.
                  </p>
                </button>
              </div>
              {savingFallback && <ActionProgress label="Updating fallback policy…" />}
            </div>

            {/* Security & Account Sync card */}
            <div className="rounded-xl border border-[var(--imp-color-border)] bg-[var(--imp-color-surface-2,rgba(255,255,255,0.02))] p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--imp-color-text)]">
                <Shield className="h-4 w-4 text-emerald-400" />
                Vault-Only Secret Storage
              </div>
              <ul className="space-y-1 text-xs text-[var(--imp-color-text-muted)] list-disc pl-4">
                <li>Your API keys are write-only in your personal Imperal Vault scope and never returned to the browser.</li>
                <li>Only non-secret status metadata (connected state and model routing) is displayed in Settings.</li>
                <li>Changes sync automatically across Imperal Panel, Webbee Desktop, Terminal, and Telegram.</li>
              </ul>
              {connectedProviders.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {connectedProviders.map((pid) => {
                    const meta = BYOLLM_PROVIDERS.find((p) => p.id === pid);
                    return (
                      <span
                        key={pid}
                        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-300"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        {meta?.name ?? pid}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Danger zone: Reset all BYOLLM */}
            <div className="rounded-xl border border-red-500/25 bg-red-500/5 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 max-w-md">
                <AlertTriangle className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-[var(--imp-color-text)]">
                    Reset all BYOLLM settings &amp; remove Vault keys
                  </div>
                  <p className="text-[11px] text-[var(--imp-color-text-muted)] mt-0.5">
                    Deletes all stored provider API keys from your personal Vault and restores Imperal Cloud defaults.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {confirmReset && (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[44px] px-3 text-xs text-[var(--imp-color-text-muted)] hover:text-[var(--imp-color-text)]"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => void handleResetAll()}
                  className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                    confirmReset
                      ? 'border-red-500 bg-red-500/20 text-red-200'
                      : 'border-red-500/40 text-red-300 hover:bg-red-500/10'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {resetting
                    ? 'Resetting…'
                    : confirmReset
                      ? 'Confirm full reset'
                      : 'Reset BYOLLM'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
