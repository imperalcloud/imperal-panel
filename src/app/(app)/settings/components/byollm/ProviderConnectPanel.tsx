'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wifi,
} from 'lucide-react';
import { ActionProgress, Field, InlineError } from '@imperal/ui-kit';
import { useToast } from '@/components/ui/Toast';
import {
  BYOLLM_PROVIDERS,
  PROVIDER_BY_ID,
  describeTestError,
  sanitizeApiKeyInput,
  validateCustomEndpointUrl,
  validateKeyFormat,
  type ByollmConfig,
  type ByollmProviderId,
  type ByollmTestResponse,
} from './byollmMeta';

interface ProviderConnectPanelProps {
  config: ByollmConfig;
  onConfigUpdated: (next: ByollmConfig, refreshProvider?: string) => void;
}

export function ProviderConnectPanel({
  config,
  onConfigUpdated,
}: ProviderConnectPanelProps) {
  const { toast } = useToast();

  // Default to OpenRouter or first connected provider
  const initialProvider = useMemo<ByollmProviderId>(() => {
    const connected = BYOLLM_PROVIDERS.find((p) => config.providers?.[p.id]?.has_key);
    return connected ? connected.id : 'openrouter';
  }, [config.providers]);

  const [selectedId, setSelectedId] = useState<ByollmProviderId>(initialProvider);
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [baseUrlInput, setBaseUrlInput] = useState('');
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [oauthStarting, setOauthStarting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [testResult, setTestResult] = useState<ByollmTestResponse | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const meta = PROVIDER_BY_ID[selectedId] ?? BYOLLM_PROVIDERS[0];
  const providerState = config.providers?.[selectedId];
  const isConnected = Boolean(providerState?.has_key);

  useEffect(() => {
    setApiKeyInput('');
    setShowKey(false);
    setBaseUrlInput(providerState?.base_url || '');
    setTestResult(null);
    setFormError(null);
    setConfirmDisconnect(false);
  }, [selectedId, providerState?.base_url]);

  const cleanedKey = useMemo(() => sanitizeApiKeyInput(apiKeyInput), [apiKeyInput]);
  const keyValidation = useMemo(() => {
    if (!cleanedKey) return null;
    return validateKeyFormat(selectedId, cleanedKey);
  }, [selectedId, cleanedKey]);

  const urlValidation = useMemo(() => {
    if (!meta.requiresBaseUrl) return null;
    if (!baseUrlInput.trim()) return { ok: false, message: 'Enter an HTTPS endpoint URL.' };
    return validateCustomEndpointUrl(baseUrlInput);
  }, [meta.requiresBaseUrl, baseUrlInput]);

  async function handleOpenRouterOAuth() {
    setFormError(null);
    setOauthStarting(true);
    try {
      const callbackUrl = `${window.location.origin}/settings/ai/oauth/openrouter`;
      const res = await fetch('/api/settings/llm/oauth/openrouter/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callback_url: callbackUrl, surface: 'panel' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          typeof data?.detail === 'string'
            ? data.detail
            : data?.error || 'Could not start OpenRouter authorization.';
        setFormError(msg);
        setOauthStarting(false);
        return;
      }
      const authorizeUrl = String(data?.authorize_url || '');
      if (!authorizeUrl.startsWith('https://openrouter.ai/')) {
        setFormError('Received an unexpected authorization URL.');
        setOauthStarting(false);
        return;
      }
      window.location.assign(authorizeUrl);
    } catch {
      setFormError('Network error while starting OpenRouter authorization.');
      setOauthStarting(false);
    }
  }

  async function handleTestConnection() {
    setFormError(null);
    setTestResult(null);

    if (!cleanedKey && !isConnected) {
      setFormError('Paste an API key first before testing the connection.');
      return;
    }
    if (cleanedKey && keyValidation && !keyValidation.ok) {
      setFormError(keyValidation.error || 'Invalid API key format.');
      return;
    }
    if (meta.requiresBaseUrl && urlValidation && !urlValidation.ok) {
      setFormError(('error' in urlValidation ? urlValidation.error : undefined) || 'Invalid custom endpoint URL.');
      return;
    }

    setTesting(true);
    try {
      const body: Record<string, unknown> = {
        provider: selectedId,
      };
      if (cleanedKey) {
        body.api_key = cleanedKey;
      }
      if (meta.requiresBaseUrl && baseUrlInput.trim()) {
        body.base_url = baseUrlInput.trim();
      }
      const res = await fetch('/api/settings/llm/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data: ByollmTestResponse & { detail?: string; error?: string } = await res
        .json()
        .catch(() => ({ ok: false, error_code: 'UPSTREAM_ERROR', message: 'Unexpected response' }));

      if (!res.ok && data.ok !== false) {
        setFormError(
          typeof data?.detail === 'string'
            ? data.detail
            : data?.error || `Connection test failed (HTTP ${res.status}).`,
        );
      } else {
        setTestResult(data);
        if (data.ok) {
          toast(`${meta.name} connection verified`, 'success');
        }
      }
    } catch {
      setFormError('Network error while testing the provider connection.');
    } finally {
      setTesting(false);
    }
  }

  async function handleSaveKey() {
    setFormError(null);

    if (!cleanedKey && !isConnected) {
      setFormError('Enter an API key to save.');
      return;
    }
    if (cleanedKey && keyValidation && !keyValidation.ok) {
      setFormError(keyValidation.error || 'Invalid API key format.');
      return;
    }
    if (meta.requiresBaseUrl && urlValidation && !urlValidation.ok) {
      setFormError(('error' in urlValidation ? urlValidation.error : undefined) || 'Invalid custom endpoint URL.');
      return;
    }

    setSaving(true);
    try {
      const providerPatch: Record<string, unknown> = {
        auth_mode: 'api_key',
      };
      if (cleanedKey) {
        providerPatch.api_key = cleanedKey;
      }
      if (meta.requiresBaseUrl) {
        providerPatch.base_url = baseUrlInput.trim();
      }
      if (testResult?.ok) {
        providerPatch.verified_at = new Date().toISOString();
        if (typeof testResult.models_count === 'number') {
          providerPatch.models_count = testResult.models_count;
        }
      }

      const res = await fetch('/api/settings/llm', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providers: {
            [selectedId]: providerPatch,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          typeof data?.detail === 'string'
            ? data.detail
            : data?.detail?.message || data?.error || 'Could not save provider settings.';
        setFormError(msg);
        return;
      }

      // Immediately clear raw secret from browser memory
      setApiKeyInput('');
      setShowKey(false);
      toast(`${meta.name} saved securely to your Vault`, 'success');
      onConfigUpdated(data as ByollmConfig, selectedId);
    } catch {
      setFormError('Network error while saving provider settings.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDisconnect() {
    if (!confirmDisconnect) {
      setConfirmDisconnect(true);
      return;
    }
    setFormError(null);
    setDisconnecting(true);
    try {
      const res = await fetch(`/api/settings/llm/keys/${encodeURIComponent(selectedId)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(
          typeof data?.detail === 'string'
            ? data.detail
            : data?.error || 'Failed to disconnect provider.',
        );
        return;
      }
      setConfirmDisconnect(false);
      setApiKeyInput('');
      setTestResult(null);
      toast(`${meta.name} key removed from Vault`, 'info');
      if (data?.config) {
        onConfigUpdated(data.config as ByollmConfig);
      }
    } catch {
      setFormError('Network error while disconnecting provider.');
    } finally {
      setDisconnecting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Circular provider avatar selector */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-medium text-[var(--imp-color-text-muted)]">
            Choose a provider to connect
          </span>
          <span className="text-[11px] text-[var(--imp-color-text-subtle)]">
            Keys are stored write-only in your Vault
          </span>
        </div>

        <div
          role="listbox"
          aria-label="AI Providers"
          className="grid grid-cols-3 sm:grid-cols-5 gap-2"
        >
          {BYOLLM_PROVIDERS.map((p) => {
            const state = config.providers?.[p.id];
            const connected = Boolean(state?.has_key);
            const active = selectedId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => setSelectedId(p.id)}
                className={`group relative flex flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 min-h-[76px] border text-center transition-all ${
                  active
                    ? 'border-[var(--imp-color-primary)] bg-[var(--imp-color-primary-subtle,rgba(59,130,246,0.12))] shadow-sm'
                    : 'border-[var(--imp-color-border)] bg-[var(--imp-color-surface-1)] hover:border-[var(--imp-color-border-strong,var(--imp-color-primary))]'
                }`}
              >
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full text-xs font-semibold text-white shadow-sm"
                    style={{ background: p.accent }}
                  >
                    {p.monogram}
                  </span>
                  {connected && (
                    <span
                      title="Connected"
                      className="absolute -bottom-0.5 -right-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-[var(--imp-color-surface-1)]"
                    >
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>

                <span className="text-[11px] font-medium leading-tight text-[var(--imp-color-text)] truncate max-w-full">
                  {p.shortLabel}
                </span>

                {p.supportsOAuth && (
                  <span className="text-[9px] leading-none px-1.5 py-0.5 rounded-full bg-[var(--imp-color-surface-2,rgba(148,163,184,0.14))] text-[var(--imp-color-text-muted)]">
                    OAuth
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected provider detail card */}
      <div className="rounded-xl border border-[var(--imp-color-border)] bg-[var(--imp-color-surface-1)] p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              aria-hidden="true"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white shadow-sm"
              style={{ background: meta.accent }}
            >
              {meta.monogram}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-[var(--imp-color-text)]">
                  {meta.name}
                </h3>
                {isConnected ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
                    <ShieldCheck className="h-3 w-3" />
                    Connected
                    {providerState?.key_hint ? ` · ${providerState.key_hint}` : ''}
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-[var(--imp-color-surface-2,rgba(148,163,184,0.12))] px-2 py-0.5 text-[11px] text-[var(--imp-color-text-subtle)]">
                    Not connected
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--imp-color-text-muted)] mt-0.5">
                {meta.tagline}
              </p>
            </div>
          </div>

          {meta.docsUrl && (
            <a
              href={meta.docsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--imp-color-primary)] hover:underline min-h-[36px] px-2"
            >
              Get API key
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>

        {/* OpenRouter 1-click PKCE OAuth banner */}
        {meta.supportsOAuth && (
          <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--imp-color-text)]">
                <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
                1-click connect with OpenRouter
              </div>
              <p className="text-xs text-[var(--imp-color-text-muted)]">
                Authorizes with PKCE, saves your key straight into your Vault, and loads hundreds of compatible models automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenRouterOAuth}
              disabled={oauthStarting}
              className="shrink-0 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--imp-color-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              {oauthStarting ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  Redirecting…
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  {isConnected ? 'Reconnect via OpenRouter' : 'Connect with OpenRouter'}
                </>
              )}
            </button>
          </div>
        )}

        {/* Custom endpoint URL for OpenAI-compatible */}
        {meta.requiresBaseUrl && (
          <Field
            controlId="byollm-custom-base-url"
            label="HTTPS Base URL"
            required
            description="Must be a public HTTPS OpenAI-compatible endpoint (e.g. https://api.example.com/v1). Private LAN and localhost URLs are blocked in cloud mode."
            error={urlValidation && !urlValidation.ok ? ('error' in urlValidation ? urlValidation.error : 'Invalid URL') : undefined}
          >
            {({ id }) => (
              <input
              id={id}
              type="url"
              value={baseUrlInput}
              onChange={(e) => {
                setBaseUrlInput(e.target.value);
                setFormError(null);
              }}
              placeholder="https://api.example.com/v1"
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-[44px] rounded-lg border border-[var(--imp-color-border)] bg-[var(--imp-color-surface-0)] px-3 py-2 text-xs text-[var(--imp-color-text)] placeholder:text-[var(--imp-color-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--imp-color-primary)]"
            />
            )}
          </Field>
        )}

        {/* Stage 1: API key input */}
        <Field
          controlId="byollm-api-key"
          label={
            meta.supportsOAuth
              ? 'Or paste an OpenRouter API key manually'
              : isConnected
                ? 'Replace API key (leave empty to keep saved key)'
                : 'API Key'
          }
          description={
            isConnected
              ? 'Your existing key is stored in Vault and never shown again. Paste a new key only to rotate it.'
              : `Format: ${meta.keyPrefixHint}`
          }
          error={keyValidation && !keyValidation.ok ? keyValidation.error : undefined}
        >
          {({ id }) => (
            <div className="relative flex items-center">
            <KeyRound className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-[var(--imp-color-text-subtle)]" />
            <input
              id={id}
              type={showKey ? 'text' : 'password'}
              value={apiKeyInput}
              onChange={(e) => {
                setApiKeyInput(e.target.value);
                setFormError(null);
                setTestResult(null);
              }}
              placeholder={
                isConnected
                  ? '•••••••••••••••• (stored securely in Vault)'
                  : meta.keyPlaceholder
              }
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-[44px] rounded-lg border border-[var(--imp-color-border)] bg-[var(--imp-color-surface-0)] pl-9 pr-11 py-2 text-xs font-mono text-[var(--imp-color-text)] placeholder:text-[var(--imp-color-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--imp-color-primary)]"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              className="absolute right-1 inline-flex h-9 w-9 items-center justify-center rounded-md text-[var(--imp-color-text-subtle)] hover:text-[var(--imp-color-text)]"
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          )}
        </Field>

        {/* Stage 2 progress / results */}
        {testing && (
          <ActionProgress label={`Verifying ${meta.name} key & discovering compatible models…`} />
        )}

        {testResult && testResult.ok && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <div className="font-medium text-emerald-300">
                Connection verified
                {typeof testResult.latency_ms === 'number'
                  ? ` (${testResult.latency_ms} ms)`
                  : ''}
              </div>
              <p className="text-[var(--imp-color-text-muted)]">
                {typeof testResult.models_count === 'number' && testResult.models_count > 0
                  ? `Discovered ${testResult.models_count} compatible models ready for selection.`
                  : 'Provider credentials responded normally.'}
              </p>
            </div>
          </div>
        )}

        {testResult && !testResult.ok && (
          <InlineError>{describeTestError(testResult)}</InlineError>
        )}

        {formError && <InlineError>{formError}</InlineError>}

        {/* Stage 2 & 3 actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing || saving || (!cleanedKey && !isConnected)}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--imp-color-border)] bg-[var(--imp-color-surface-0)] px-3.5 py-2 text-xs font-medium text-[var(--imp-color-text)] hover:border-[var(--imp-color-primary)] disabled:opacity-50 transition-colors"
            >
              <Wifi className="h-3.5 w-3.5" />
              {testing ? 'Testing…' : isConnected && !cleanedKey ? 'Test saved key' : 'Test connection'}
            </button>

            <button
              type="button"
              onClick={handleSaveKey}
              disabled={
                saving ||
                testing ||
                (!cleanedKey && !meta.requiresBaseUrl) ||
                (!cleanedKey && !isConnected)
              }
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--imp-color-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {saving ? 'Saving to Vault…' : isConnected ? 'Update in Vault' : 'Save key to Vault'}
            </button>
          </div>

          {isConnected && (
            <div className="flex items-center gap-2">
              {confirmDisconnect && (
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect(false)}
                  className="min-h-[44px] px-2.5 text-xs text-[var(--imp-color-text-muted)] hover:text-[var(--imp-color-text)]"
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={disconnecting}
                className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  confirmDisconnect
                    ? 'border-red-500/60 bg-red-500/20 text-red-300'
                    : 'border-red-500/30 text-red-400 hover:bg-red-500/10'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {disconnecting
                  ? 'Removing…'
                  : confirmDisconnect
                    ? `Confirm remove ${meta.shortLabel}`
                    : 'Disconnect'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
