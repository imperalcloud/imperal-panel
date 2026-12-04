'use client';

import { useEffect, useState } from 'react';
import { useSession } from '@/lib/use-session';

// Browser-login consent screen for `imperal-mcp login`. The CLI opens this URL
// with ?redirect_uri=<loopback>&state=&code_challenge=&code_challenge_method=S256.
// This route is protected by middleware (a panel session is required). On
// "Authorize" we POST /api/auth/cli-code (which mints a one-time code on the
// gateway as the logged-in user) and redirect the browser back to the CLI's
// loopback with ?code=&state=. The CLI exchanges the code (with its PKCE
// verifier) for tokens, the code in this redirect is single-use and useless
// without the verifier.

interface Params {
  redirect_uri: string;
  state: string;
  code_challenge: string;
}

function isLoopback(redirectUri: string): boolean {
  try {
    const u = new URL(redirectUri);
    return u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost');
  } catch {
    return false;
  }
}

function backTo(redirectUri: string, query: Record<string, string>): string {
  const sep = redirectUri.includes('?') ? '&' : '?';
  const qs = Object.entries(query)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  return redirectUri + sep + qs;
}

const card: React.CSSProperties = {
  maxWidth: 420, margin: '12vh auto', padding: '2rem',
  border: '1px solid rgba(128,128,128,0.3)', borderRadius: 12,
  fontFamily: 'system-ui, sans-serif', lineHeight: 1.5,
};
const btn: React.CSSProperties = {
  padding: '0.6rem 1.1rem', borderRadius: 8, border: 'none',
  fontSize: '0.95rem', cursor: 'pointer',
};

export default function CliAuthorizePage() {
  const session = useSession();
  const [params, setParams] = useState<Params | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const redirect_uri = sp.get('redirect_uri') || '';
    const state = sp.get('state') || '';
    const code_challenge = sp.get('code_challenge') || '';
    if (!redirect_uri || !state || !code_challenge) {
      setBad('This page was opened without the required parameters. Re-run `imperal-mcp login`.');
      return;
    }
    if (!isLoopback(redirect_uri)) {
      setBad('Invalid redirect target, authorization refused.');
      return;
    }
    setParams({ redirect_uri, state, code_challenge });
  }, []);

  async function authorize() {
    if (!params) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/cli-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (!res.ok) {
        setError('Authorization failed. Please try again.');
        setSubmitting(false);
        return;
      }
      const { code } = await res.json();
      window.location.href = backTo(params.redirect_uri, { code, state: params.state });
    } catch {
      setError('Network error. Please try again.');
      setSubmitting(false);
    }
  }

  function cancel() {
    if (!params) return;
    window.location.href = backTo(params.redirect_uri, { error: 'access_denied', state: params.state });
  }

  if (bad) {
    return (
      <div style={card}>
        <h2 style={{ marginTop: 0 }}>Authorize imperal-mcp</h2>
        <p style={{ color: '#c0392b' }}>{bad}</p>
      </div>
    );
  }
  if (!params) {
    return <div style={card}>Loading…</div>;
  }

  return (
    <div style={card}>
      <h2 style={{ marginTop: 0 }}>Authorize imperal-mcp</h2>
      <p>
        <strong>imperal-mcp</strong> wants to access your Imperal account
        {session?.email ? <> as <strong>{session.email}</strong></> : null} so it can
        build and operate apps on your behalf from your terminal.
      </p>
      {error ? <p style={{ color: '#c0392b' }}>{error}</p> : null}
      <div style={{ display: 'flex', gap: 12, marginTop: '1.5rem' }}>
        <button
          style={{ ...btn, background: '#2563eb', color: '#fff', opacity: submitting ? 0.6 : 1 }}
          onClick={authorize}
          disabled={submitting}
        >
          {submitting ? 'Authorizing…' : 'Authorize'}
        </button>
        <button
          style={{ ...btn, background: 'transparent', border: '1px solid rgba(128,128,128,0.4)' }}
          onClick={cancel}
          disabled={submitting}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
