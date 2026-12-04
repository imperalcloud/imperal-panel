'use client';
import { useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Plug, X } from 'lucide-react';
import { Surface } from '@/components/primitives';

type AuthMode = 'key' | 'password';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Fired after a successful create so the opener can refresh the list. */
  onCreated: () => void;
}

const FIELD_CLASS =
  'w-full bg-card border border-default rounded-lg px-3 py-1.5 text-sm text-body focus:outline-none focus:ring-2 focus:ring-primary transition-colors';

const TAB_CLASS_ACTIVE = 'px-3 py-1.5 text-xs rounded-lg border border-primary/50 bg-primary/20 text-primary transition-colors';
const TAB_CLASS_INACTIVE = 'px-3 py-1.5 text-xs rounded-lg border border-default text-muted hover:border-strong hover:text-body transition-colors';

/**
 * AddConnectionModal, register an SSH target.
 *
 * The private-key / password field is write-only, mirroring the BYOLLM /
 * extension-secrets contract: posted once on submit, then wiped from local
 * state immediately (never re-shown, never read back from the server).
 */
export default function AddConnectionModal({ open, onClose, onCreated }: Props) {
  const [label, setLabel] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [username, setUsername] = useState('');
  const [authMode, setAuthMode] = useState<AuthMode>('key');
  const [privateKey, setPrivateKey] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = useCallback(() => {
    setLabel('');
    setEndpoint('');
    setUsername('');
    setAuthMode('key');
    setPrivateKey('');
    setPassword('');
    setError(null);
  }, []);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [reset, onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {
        kind: 'ssh',
        endpoint,
        username,
        auth_mode: authMode,
      };
      if (label) body.label = label;
      if (authMode === 'key') body.private_key = privateKey;
      else body.password = password;

      const res = await fetch('/api/connections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      // Credential state is wiped the moment it has been sent, win or lose
      // this field never lingers in memory for a retry/copy.
      setPrivateKey('');
      setPassword('');

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data?.detail?.error || data?.error || 'Could not add this connection.');
        return;
      }
      reset();
      onCreated();
    } catch {
      setPrivateKey('');
      setPassword('');
      setError('Network error.');
    } finally {
      setBusy(false);
    }
  }

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" onClick={handleClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm animate-[fadeIn_.15s_ease-out]" />

      <Surface
        tier={1}
        bordered
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Add connection"
        className="relative w-full max-w-sm rounded-2xl shadow-2xl shadow-black/50 p-6 animate-[popIn_.18s_cubic-bezier(.16,1,.3,1)]"
      >
        <button
          onClick={handleClose}
          aria-label="Close"
          className="absolute top-3 right-3 w-7 h-7 rounded-lg flex items-center justify-center text-muted hover:text-body hover:bg-card transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-5">
          <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shadow-lg">
            <Plug className="w-4 h-4 text-on-primary" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-body leading-tight">Add connection</h3>
            <p className="text-xs text-muted">Register an SSH target for Webbee</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs text-muted mb-1">Label (optional)</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="prod box"
              maxLength={100}
              className={FIELD_CLASS}
            />
          </div>

          <div>
            <label className="block text-xs text-muted mb-1">Host (or host:port)</label>
            <input
              type="text"
              value={endpoint}
              onChange={(e) => setEndpoint(e.target.value)}
              placeholder="1.2.3.4:22"
              required
              className={FIELD_CLASS}
            />
          </div>

          <div>
            <label className="block text-xs text-muted mb-1">Username</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="root"
              required
              className={FIELD_CLASS}
            />
          </div>

          <div>
            <label className="block text-xs text-muted mb-1">Authentication</label>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setAuthMode('key')}
                className={authMode === 'key' ? TAB_CLASS_ACTIVE : TAB_CLASS_INACTIVE}
              >
                Private key
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('password')}
                className={authMode === 'password' ? TAB_CLASS_ACTIVE : TAB_CLASS_INACTIVE}
              >
                Password
              </button>
            </div>
          </div>

          {authMode === 'key' ? (
            <div>
              <label className="block text-xs text-muted mb-1">Private key</label>
              <textarea
                value={privateKey}
                onChange={(e) => setPrivateKey(e.target.value)}
                placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                required
                rows={4}
                spellCheck={false}
                autoComplete="off"
                className={`${FIELD_CLASS} text-xs font-mono resize-none`}
              />
              <p className="text-xs text-subtle mt-1">Stored encrypted. Written once, never shown again.</p>
            </div>
          ) : (
            <div>
              <label className="block text-xs text-muted mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
                className={FIELD_CLASS}
              />
              <p className="text-xs text-subtle mt-1">Stored encrypted. Written once, never shown again.</p>
            </div>
          )}

          {error && <p className="text-xs text-danger">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleClose}
              disabled={busy}
              className="px-3 py-1.5 rounded-lg border border-default text-muted hover:text-body text-xs transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-xs font-medium transition-colors"
            >
              {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Add connection
            </button>
          </div>
        </form>
      </Surface>
    </div>,
    document.body,
  );
}
