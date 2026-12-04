'use client';
import { useState, useEffect, useRef, useCallback } from 'react';

const TZ_STORAGE_KEY = 'imperal:user:timezone';

const TIMEZONE_GROUPS = [
  { region: 'Americas', zones: [
    'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
    'America/Toronto', 'America/Sao_Paulo', 'America/Mexico_City',
  ]},
  { region: 'Europe', zones: [
    'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Amsterdam',
    'Europe/Moscow', 'Europe/Kyiv', 'Europe/Istanbul',
  ]},
  { region: 'Asia / Pacific', zones: [
    'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Kolkata', 'Asia/Dubai',
    'Asia/Singapore', 'Australia/Sydney', 'Pacific/Auckland',
  ]},
  { region: 'Other', zones: ['UTC'] },
];

function fmt(tz: string): string {
  try {
    return new Date().toLocaleTimeString('en-US', {
      hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz,
    });
  } catch { return '--:--'; }
}

function abbr(tz: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' })
      .formatToParts(new Date()).find(p => p.type === 'timeZoneName')?.value || tz;
  } catch { return tz; }
}

function fullDate(tz: string): string {
  try {
    return new Date().toLocaleDateString('en-US', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: tz,
    });
  } catch { return ''; }
}

function label(tz: string): string {
  const city = tz.split('/').pop()?.replace(/_/g, ' ') || tz;
  return city;
}

function readCachedTz(): string | null {
  try {
    return localStorage.getItem(TZ_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeCachedTz(tz: string): void {
  try {
    localStorage.setItem(TZ_STORAGE_KEY, tz);
  } catch {}
}

interface Props {
  timezone?: string;
  onTimezoneChange?: (tz: string) => void;
}

export default function SystemClock({ timezone: propTz = 'UTC', onTimezoneChange }: Props) {
  // Use localStorage as primary source so clock survives navigation re-renders
  const [tz, setTz] = useState(propTz);
  const [time, setTime] = useState('--:--');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Sync from prop if it changes (e.g. server provided a different value)
  useEffect(() => {
    // On mount: prefer localStorage (user's last selection), fallback to server prop
    const cached = readCachedTz();
    if (cached) {
      setTz(cached);
    } else if (propTz && propTz !== 'UTC') {
      setTz(propTz);
      writeCachedTz(propTz);
    }
  }, [propTz]);

  // Cache timezone whenever it changes
  useEffect(() => {
    writeCachedTz(tz);
  }, [tz]);

  // Listen for timezone changes from Settings page
  useEffect(() => {
    const handler = (e: Event) => {
      const newTz = (e as CustomEvent).detail?.timezone;
      if (newTz && newTz !== tz) {
        setTz(newTz);
      }
    };
    window.addEventListener('imperal:timezone-changed', handler);
    return () => window.removeEventListener('imperal:timezone-changed', handler);
  }, [tz]);

  // Update clock display
  useEffect(() => {
    setTime(fmt(tz));
    const id = setInterval(() => setTime(fmt(tz)), 10000);
    return () => clearInterval(id);
  }, [tz]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const selectTz = useCallback(async (newTz: string) => {
    setSaving(true);
    try {
      const res = await fetch('/api/me/timezone', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timezone: newTz }),
      });
      if (res.ok) {
        setTz(newTz);
        writeCachedTz(newTz);
        // Invalidate GlobalNav cache so it fetches fresh timezone on reload
        try { localStorage.removeItem('imperal:nav:data'); } catch {}
        if (onTimezoneChange) onTimezoneChange(newTz);
      }
    } catch {}
    setSaving(false);
    setOpen(false);
  }, [onTimezoneChange]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        className="flex h-6 items-center gap-1.5 px-1.5 rounded-md hover:bg-zinc-700/50 transition-colors"
      >
        <span className="text-xs text-zinc-200 font-mono tabular-nums tracking-tight">{time}</span>
        <span className="text-[10px] text-zinc-500 font-medium hidden sm:inline">{abbr(tz)}</span>
      </button>

      {open && (
        <>
          {/* Mobile overlay */}
          <div className="fixed inset-0 bg-black/30 sm:hidden z-40" onClick={() => setOpen(false)} />

          {/* Dropdown: bottom-sheet on mobile, regular dropdown on desktop */}
          <div className="fixed inset-x-4 bottom-16 sm:bottom-auto sm:inset-x-auto sm:absolute sm:top-full sm:mt-2 sm:right-0 w-auto sm:w-72 bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl shadow-black/50 z-50 overflow-hidden">
            {/* Current time header */}
            <div className="px-4 py-3 bg-zinc-800/50">
              <div className="text-2xl text-body font-mono tabular-nums tracking-tight">
                {time}
              </div>
              <div className="text-sm text-zinc-300 mt-0.5">{fullDate(tz)}</div>
              <div className="text-xs text-zinc-500 mt-0.5">{tz.replace(/_/g, ' ').replace(/\//g, ' / ')}</div>
            </div>

            {/* Timezone selector */}
            <div className="max-h-64 overflow-y-auto">
              {TIMEZONE_GROUPS.map(group => (
                <div key={group.region}>
                  <div className="px-4 py-1.5 text-[10px] uppercase tracking-widest text-zinc-600 font-semibold bg-zinc-900/80 sticky top-0 backdrop-blur-sm">
                    {group.region}
                  </div>
                  {group.zones.map(z => {
                    const isActive = z === tz;
                    return (
                      <button
                        key={z}
                        onClick={() => selectTz(z)}
                        disabled={saving}
                        className={`w-full text-left px-4 py-2 flex items-center justify-between transition-colors ${
                          isActive
                            ? 'bg-blue-600/10 text-blue-400'
                            : 'text-muted hover:bg-raised hover:text-body'
                        } ${saving ? 'opacity-50' : ''}`}
                      >
                        <span className="text-xs">{label(z)}</span>
                        <span className="text-[11px] text-zinc-500 font-mono tabular-nums">{fmt(z)}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
