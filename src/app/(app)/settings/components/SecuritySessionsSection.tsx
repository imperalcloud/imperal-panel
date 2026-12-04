'use client';
import { useState, useEffect, useCallback } from 'react';
import ConnectTelegramModal from '@/components/chat/ConnectTelegramModal';

interface Session {
  session_id: string;
  surface: string;
  ip_address: string | null;
  user_agent: string | null;
  label: string | null;
  started_at: string;
  last_seen_at: string;
  current: boolean;
}

type TgStatus = 'loading' | 'connected' | 'disconnected' | 'hidden';

function fmtWhen(iso: string): string {
  try {
    const d = new Date(/[Z+]/.test(iso) ? iso : iso + 'Z');
    const mins = Math.floor((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    if (days < 30) return `${days}d ago`;
    return d.toLocaleDateString();
  } catch {
    return iso;
  }
}

export default function SecuritySessionsSection() {
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null); // session_id or 'others'
  const [toast, setToast] = useState<{ msg: string; kind: 'ok' | 'err' } | null>(null);

  const [tgStatus, setTgStatus] = useState<TgStatus>('loading');
  const [tgBusy, setTgBusy] = useState(false);
  const [tgModal, setTgModal] = useState(false);

  const showToast = useCallback((msg: string, kind: 'ok' | 'err' = 'ok') => {
    setToast({ msg, kind });
    setTimeout(() => setToast(null), 2500);
  }, []);

  const load = useCallback(() => {
    fetch('/api/auth/sessions')
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(d => setSessions(d.sessions || []))
      .catch(() => setSessions([]))
      .finally(() => setLoading(false));
  }, []);

  const loadTg = useCallback(() => {
    fetch('/api/connectors/telegram/status')
      .then(r => {
        if (r.status === 403) { setTgStatus('hidden'); return null; }
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then(d => { if (d) setTgStatus(d.linked ? 'connected' : 'disconnected'); })
      .catch(() => setTgStatus('hidden'));
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadTg(); }, [loadTg]);

  const revoke = useCallback(async (id: string) => {
    setBusy(id);
    try {
      const res = await fetch(`/api/auth/sessions/${id}/revoke`, { method: 'POST' });
      if (!res.ok) throw new Error();
      setSessions(prev => (prev || []).filter(s => s.session_id !== id));
      showToast('Session revoked');
    } catch {
      showToast('Failed to revoke', 'err');
    }
    setBusy(null);
  }, [showToast]);

  const revokeOthers = useCallback(async () => {
    setBusy('others');
    try {
      const res = await fetch('/api/auth/sessions/revoke-others', { method: 'POST' });
      if (!res.ok) throw new Error();
      setSessions(prev => (prev || []).filter(s => s.current));
      showToast('Signed out other sessions');
    } catch {
      showToast('Failed to sign out others', 'err');
    }
    setBusy(null);
  }, [showToast]);

  const disconnectTelegram = useCallback(async () => {
    setTgBusy(true);
    try {
      const res = await fetch('/api/connectors/telegram/unlink', { method: 'POST' });
      if (!res.ok) throw new Error();
      setTgStatus('disconnected');
      showToast('Telegram disconnected');
    } catch {
      showToast('Failed to disconnect Telegram', 'err');
    }
    setTgBusy(false);
  }, [showToast]);

  const others = (sessions || []).filter(s => !s.current);

  return (
    <section className="mb-8">
      <h2 className="text-sm font-medium text-gray-300 uppercase tracking-wider mb-4">Security</h2>
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-4">
        {toast && (
          <div className={`px-3 py-2 rounded-lg text-xs font-medium ${
            toast.kind === 'ok'
              ? 'bg-green-900/50 text-green-300 border border-green-800/50'
              : 'bg-red-900/50 text-red-300 border border-red-800/50'
          }`}>{toast.msg}</div>
        )}

        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="text-sm text-gray-200">Active sessions</span>
            <p className="text-xs text-gray-500 mt-0.5">
              Where your Imperal account is signed in, terminal (webbee), API, and web.
            </p>
          </div>
          {others.length > 0 && (
            <button
              onClick={revokeOthers}
              disabled={busy !== null}
              className="px-3 py-1.5 text-xs rounded-lg border border-gray-700 text-gray-400 hover:border-red-500/50 hover:text-red-300 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              {busy === 'others' ? 'Signing out…' : 'Sign out other sessions'}
            </button>
          )}
        </div>

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <div className="animate-spin w-4 h-4 border-2 border-gray-700 border-t-blue-500 rounded-full" />
            Loading…
          </div>
        ) : (sessions && sessions.length > 0) ? (
          <div className="divide-y divide-gray-800 border border-gray-800 rounded-lg overflow-hidden">
            {sessions.map(s => (
              <div key={s.session_id} className="flex items-center justify-between gap-3 px-3 py-2.5 bg-app/40">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-200 truncate">{s.label || s.surface}</span>
                    {s.current && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-green-900/40 text-green-300 border border-green-800/50 whitespace-nowrap">
                        This device
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 truncate">
                    {s.ip_address || 'unknown IP'} · active {fmtWhen(s.last_seen_at)}
                  </p>
                </div>
                {!s.current && (
                  <button
                    onClick={() => revoke(s.session_id)}
                    disabled={busy !== null}
                    className="px-2.5 py-1 text-xs rounded-lg border border-gray-700 text-gray-400 hover:border-red-500/50 hover:text-red-300 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {busy === s.session_id ? '…' : 'Revoke'}
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-gray-600">No active sessions found.</p>
        )}

        {(tgStatus === 'connected' || tgStatus === 'disconnected') && (
          <div>
            <span className="text-sm text-gray-200">Connected messengers</span>
            <div className="mt-2 divide-y divide-gray-800 border border-gray-800 rounded-lg overflow-hidden">
              <div className="flex items-center justify-between gap-3 px-3 py-2.5 bg-app/40">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`inline-block w-2 h-2 rounded-full shrink-0 ${
                      tgStatus === 'connected' ? 'bg-green-500' : 'bg-gray-600'
                    }`} />
                    <span className="text-sm text-gray-200 truncate">Telegram</span>
                  </div>
                  <p className={`text-xs mt-0.5 truncate ${
                    tgStatus === 'connected' ? 'text-green-400' : 'text-gray-500'
                  }`}>
                    {tgStatus === 'connected' ? 'Connected' : 'Not connected'}
                  </p>
                </div>
                {tgStatus === 'connected' ? (
                  <button
                    onClick={disconnectTelegram}
                    disabled={tgBusy}
                    className="px-2.5 py-1 text-xs rounded-lg border border-gray-700 text-gray-400 hover:border-red-500/50 hover:text-red-300 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {tgBusy ? '…' : 'Disconnect'}
                  </button>
                ) : (
                  <button
                    onClick={() => setTgModal(true)}
                    className="px-2.5 py-1 text-xs rounded-lg border border-gray-700 text-gray-400 hover:border-blue-500/50 hover:text-blue-300 transition-colors whitespace-nowrap"
                  >
                    Connect
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <ConnectTelegramModal open={tgModal} onClose={() => setTgModal(false)} onChanged={loadTg} />
    </section>
  );
}
