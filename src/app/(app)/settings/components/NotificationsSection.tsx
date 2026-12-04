'use client';
import { useCallback, useEffect, useState } from 'react';
import ConnectTelegramModal from '@/components/chat/ConnectTelegramModal';

type Channel = 'bell' | 'telegram' | 'email';
const CHANNELS: Channel[] = ['bell', 'telegram', 'email'];
const CHANNEL_LABEL: Record<Channel, string> = { bell: 'Bell', telegram: 'Telegram', email: 'Email' };

interface NotifPrefs { enabled: boolean; default: Channel[]; apps: Record<string, Channel[]> }
interface AppRow { app_id: string; name: string }
const DEFAULT_PREFS: NotifPrefs = { enabled: true, default: ['bell'], apps: {} };

interface Row { id: string | null; label: string; hint?: string }

function RowLine({ row, channels, tgLinked, hasOverride, onToggle, onReset, saving }: {
  row: Row;
  channels: Channel[];
  tgLinked: boolean | null;
  hasOverride: boolean;
  onToggle: (ch: Channel) => void;
  onReset: () => void;
  saving: boolean;
}) {
  const muted = channels.length === 0 && hasOverride;
  return (
    <>
      <div>
        <span className={`text-sm ${muted ? 'text-gray-500' : 'text-gray-300'}`}>{row.label}</span>
        {row.hint && <p className="text-xs text-gray-600">{row.hint}</p>}
      </div>
      {CHANNELS.map(ch => (
        <input
          key={ch}
          type="checkbox"
          checked={channels.includes(ch)}
          onChange={() => onToggle(ch)}
          disabled={saving || (ch === 'telegram' && tgLinked === false)}
          className="w-4 h-4 accent-blue-600 mx-auto block cursor-pointer"
        />
      ))}
      {hasOverride ? (
        <button
          onClick={onReset}
          title="Use default"
          className="text-gray-500 hover:text-gray-300 text-xs"
        >
          ↺
        </button>
      ) : (
        <div />
      )}
    </>
  );
}

export default function NotificationsSection() {
  const [prefs, setPrefs] = useState<NotifPrefs>(DEFAULT_PREFS);
  const [apps, setApps] = useState<AppRow[]>([]);
  const [tgLinked, setTgLinked] = useState<boolean | null>(null);
  const [tgModal, setTgModal] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/settings').then(r => r.json())
      .then(d => { if (d?.notifications) setPrefs({ ...DEFAULT_PREFS, ...d.notifications }); })
      .catch(() => {});
    fetch('/api/me/extensions').then(r => r.json())
      .then(d => setApps(((d?.extensions || []) as any[])
        .filter(e => e.has_access !== false && e.enabled !== false)
        .map(e => ({ app_id: e.app_id, name: e.name || e.app_id }))))
      .catch(() => {});
    fetch('/api/connectors/telegram/status').then(r => (r.ok ? r.json() : null))
      .then(d => setTgLinked(d ? !!d.linked : null)).catch(() => setTgLinked(null));
  }, []);

  const save = useCallback(async (next: NotifPrefs) => {
    setPrefs(next); // optimistic
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifications: next }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      if (data?.notifications) setPrefs({ ...DEFAULT_PREFS, ...data.notifications });
    } catch { /* next poll of /api/settings restores server truth */ }
    setSaving(false);
  }, []);

  const rowChannels = (appId: string | null): Channel[] =>
    appId === null ? prefs.default : (prefs.apps[appId] ?? prefs.default);
  const rowHasOverride = (appId: string) => appId in prefs.apps;

  function toggleChannel(appId: string | null, ch: Channel) {
    const cur = rowChannels(appId);
    const next = cur.includes(ch) ? cur.filter(c => c !== ch) : [...cur, ch];
    if (appId === null) save({ ...prefs, default: next });
    else save({ ...prefs, apps: { ...prefs.apps, [appId]: next } });
  }
  const resetRow = (appId: string) => {
    const { [appId]: _gone, ...rest } = prefs.apps;
    save({ ...prefs, apps: rest });
  };

  const rows: Row[] = [
    { id: null, label: 'Default', hint: 'Apps without their own setting' },
    { id: 'system', label: 'System', hint: 'Platform notifications' },
    ...apps.map(a => ({ id: a.app_id as string | null, label: a.name })),
  ];

  return (
    <section className="mb-8">
      <h2 className="text-sm font-medium text-gray-300 uppercase tracking-wider mb-4">Notifications</h2>
      <div className="space-y-4 bg-gray-900 border border-gray-800 rounded-xl p-4">
        {/* Global switch, mirrors the Action Safety toggle */}
        <div className="flex items-center justify-between">
          <div>
            <span className="text-sm text-gray-200">Notifications</span>
            <p className="text-xs text-gray-500 mt-0.5">Turn all app notifications on or off</p>
          </div>
          <button onClick={() => save({ ...prefs, enabled: !prefs.enabled })} disabled={saving}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${prefs.enabled ? 'bg-blue-600' : 'bg-gray-600'}`}>
            <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${prefs.enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
          </button>
        </div>
        {tgLinked === false && (
          <p className="text-xs text-gray-500">
            Telegram is not connected:{' '}
            <button onClick={() => setTgModal(true)} className="text-blue-400 hover:text-blue-300">Connect Telegram</button>{' '}
            to route notifications there.
          </p>
        )}
        {/* Grid */}
        <div className={`${!prefs.enabled ? 'opacity-40 pointer-events-none' : ''}`}>
          <div className="grid grid-cols-[1fr_repeat(3,3.5rem)_2.5rem] gap-y-2 items-center">
            <div />
            {CHANNELS.map(ch => (
              <div key={ch} className="text-[10px] text-gray-500 uppercase tracking-wider text-center">{CHANNEL_LABEL[ch]}</div>
            ))}
            <div />
            {rows.map(row => (
              <RowLine key={row.id ?? '__default__'} row={row}
                channels={rowChannels(row.id)} tgLinked={tgLinked}
                hasOverride={row.id !== null && rowHasOverride(row.id)}
                onToggle={ch => toggleChannel(row.id, ch)}
                onReset={() => row.id !== null && resetRow(row.id)} saving={saving} />
            ))}
          </div>
        </div>
      </div>
      <ConnectTelegramModal open={tgModal} onClose={() => setTgModal(false)}
        onChanged={() => fetch('/api/connectors/telegram/status').then(r => r.json()).then(d => setTgLinked(!!d.linked)).catch(() => {})} />
    </section>
  );
}
