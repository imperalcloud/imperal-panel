'use client';

import { useEffect, useState } from 'react';
import { useSession } from '@/lib/use-session';

// Device-code verification screen for `webbee login` (RFC 8628). The CLI shows
// the user a short code and this URL. The user opens it in a browser that
// already has, or logs into, a panel session (middleware gates this route),
// enters the code, and authorizes. The panel backend (/api/auth/device-approve)
// approves the pending device authorization on the gateway as the logged-in
// user; the CLI, which is polling the gateway, then receives its tokens.
// Nothing sensitive is shown here, approval only binds the user's identity to
// the code the CLI already holds, so it works identically on a local or remote
// terminal (no loopback callback, unlike the old browser-login flow).

const CODE_LEN = 8; // XXXX-XXXX, without the separating dash

// Normalize free-form input to the canonical XXXX-XXXX shape: uppercase, drop
// anything outside [A-Z0-9], cap at 8, re-insert the dash.
function normalizeCode(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LEN);
  if (cleaned.length <= 4) return cleaned;
  return cleaned.slice(0, 4) + '-' + cleaned.slice(4);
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
const codeInput: React.CSSProperties = {
  width: '100%', padding: '0.7rem 0.9rem', marginTop: '0.4rem',
  borderRadius: 8, border: '1px solid rgba(128,128,128,0.4)',
  fontSize: '1.4rem', letterSpacing: '0.25em', textAlign: 'center',
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  background: 'transparent', color: 'inherit', boxSizing: 'border-box',
};

export default function DevicePage() {
  const session = useSession();
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const prefill = sp.get('code');
    if (prefill) setCode(normalizeCode(prefill));
  }, []);

  async function authorize() {
    const user_code = code.trim();
    if (user_code.replace(/-/g, '').length < CODE_LEN) {
      setError('Enter the full 8-character code shown in your terminal.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/device-approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_code }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Authorization failed. Please try again.');
        setSubmitting(false);
        return;
      }
      setApproved(true);
    } catch {
      setError('Network error. Please try again.');
      setSubmitting(false);
    }
  }

  if (approved) {
    return (
      <div style={card}>
        <h2 style={{ marginTop: 0 }}>Terminal connected ✓</h2>
        <p>
          The Webbee CLI is now signed in
          {session?.email ? <> as <strong>{session.email}</strong></> : null}. You can
          close this tab and return to your terminal.
        </p>
      </div>
    );
  }

  return (
    <div style={card}>
      <h2 style={{ marginTop: 0 }}>Connect your terminal</h2>
      <p>
        Enter the code shown in your terminal to sign
        {session?.email ? <> <strong>{session.email}</strong></> : ' your account'} in
        to the Webbee CLI. It will be able to build and operate apps on your
        behalf from your terminal.
      </p>
      <label style={{ display: 'block', fontSize: '0.85rem', opacity: 0.8 }}>
        Device code
        <input
          style={codeInput}
          value={code}
          onChange={(e) => setCode(normalizeCode(e.target.value))}
          onKeyDown={(e) => { if (e.key === 'Enter' && !submitting) authorize(); }}
          placeholder="XXXX-XXXX"
          autoFocus
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      {error ? <p style={{ color: '#c0392b' }}>{error}</p> : null}
      <div style={{ display: 'flex', gap: 12, marginTop: '1.5rem' }}>
        <button
          style={{ ...btn, background: '#2563eb', color: '#fff', opacity: submitting ? 0.6 : 1 }}
          onClick={authorize}
          disabled={submitting}
        >
          {submitting ? 'Authorizing…' : 'Authorize'}
        </button>
      </div>
    </div>
  );
}
