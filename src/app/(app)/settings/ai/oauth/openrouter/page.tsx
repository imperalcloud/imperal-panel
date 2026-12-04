'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ActionProgress, InlineError } from '@imperal/ui-kit';
import { CheckCircle2, ArrowLeft } from 'lucide-react';

export default function OpenRouterOAuthCallbackPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const startedRef = useRef(false);

  const [status, setStatus] = useState<'exchanging' | 'success' | 'error'>('exchanging');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [modelsCount, setModelsCount] = useState<number>(0);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const oauthError = searchParams.get('error');
    if (oauthError) {
      setStatus('error');
      setErrorMessage(
        oauthError === 'access_denied'
          ? 'OpenRouter authorization was cancelled. No key was saved.'
          : `OpenRouter returned an error: ${oauthError}`,
      );
      return;
    }

    const code = (searchParams.get('code') || '').trim();
    const state = (searchParams.get('state') || '').trim();
    if (!code || !state) {
      setStatus('error');
      setErrorMessage('Missing authorization code or state parameter. Please start connection again from Settings.');
      return;
    }

    (async () => {
      try {
        const res = await fetch('/api/settings/llm/oauth/openrouter/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, state }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const detail =
            typeof data?.detail === 'string'
              ? data.detail
              : typeof data?.error === 'string'
                ? data.error
                : `Connection failed (${res.status})`;
          setStatus('error');
          setErrorMessage(detail);
          return;
        }
        const count = Number(data?.models_count ?? 0);
        setModelsCount(count);
        setStatus('success');
        setTimeout(() => {
          router.replace(`/settings?byollm_oauth=connected&models=${count}`);
        }, 900);
      } catch {
        setStatus('error');
        setErrorMessage('Network error while completing OpenRouter authorization. Please try again.');
      }
    })();
  }, [router, searchParams]);

  return (
    <div className="min-h-full flex items-center justify-center bg-[var(--imp-color-surface-0)] text-[var(--imp-color-text)] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl bg-[var(--imp-color-surface-1)] border border-[var(--imp-color-border)] p-6 space-y-5 shadow-lg">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
            style={{ backgroundColor: 'rgba(99, 102, 241, 0.14)', color: '#6366F1' }}
          >
            OR
          </div>
          <div>
            <h1 className="text-base font-semibold">OpenRouter Connection</h1>
            <p className="text-xs text-[var(--imp-color-text-muted)]">
              Secure PKCE authorization to your personal Vault
            </p>
          </div>
        </div>

        {status === 'exchanging' && (
          <div className="space-y-3 py-2">
            <ActionProgress label="Completing OpenRouter authorization & loading compatible models…" />
            <p className="text-xs text-[var(--imp-color-text-subtle)]">
              Your API key is stored directly in your personal Imperal Vault and never exposed in the browser.
            </p>
          </div>
        )}

        {status === 'success' && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-medium text-emerald-300">OpenRouter connected</div>
              <p className="text-xs text-[var(--imp-color-text-muted)]">
                {modelsCount > 0
                  ? `Discovered ${modelsCount} compatible models. Returning to Settings…`
                  : 'Key saved to your Vault. Returning to Settings…'}
              </p>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-4">
            <InlineError>{errorMessage}</InlineError>
            <button
              type="button"
              onClick={() => router.replace('/settings')}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--imp-color-surface-2,rgba(255,255,255,0.06))] hover:opacity-90 border border-[var(--imp-color-border)] text-xs font-medium text-[var(--imp-color-text)] transition-opacity"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Settings
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
