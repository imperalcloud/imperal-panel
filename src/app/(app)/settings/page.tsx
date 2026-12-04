'use client';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useEvent } from '@/lib/use-events';
import AIProviderSection from './components/AIProviderSection';
import SecuritySessionsSection from './components/SecuritySessionsSection';
import NotificationsSection from './components/NotificationsSection';
import { useSession } from '@/lib/use-session';
import AssistantAvatar from '@/components/AssistantAvatar';
import VoiceSettings from '@/components/settings/VoiceSettings';

interface Settings {
  confirmation_enabled: boolean;
  confirmation_categories: { destructive: boolean; write: boolean };
  confirmation_timeout: number;
  retry_limit: number;
  role_policy: string | null;
  can_toggle: boolean;
  routing_context: number;
  max_tool_rounds: number;
  max_response_tokens: number;
}

const TIMEOUT_OPTIONS = [
  { label: '1 min', value: 60 },
  { label: '3 min', value: 180 },
  { label: '5 min', value: 300 },
  { label: '10 min', value: 600 },
];

const TIMEZONE_OPTIONS = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Europe/Moscow',
  'Europe/Kyiv',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Dubai',
  'Australia/Sydney',
  'Pacific/Auckland',
  'Africa/Cairo',
];

const DEFAULTS: Settings = {
  confirmation_enabled: false,
  confirmation_categories: { destructive: true, write: false },
  confirmation_timeout: 300,
  retry_limit: 2,
  role_policy: null,
  can_toggle: true,
  routing_context: 12,
  max_tool_rounds: 10,
  max_response_tokens: 1024,
};

export default function SettingsPage() {
  const session = useSession();
  const isAdmin = (session as any)?.role === 'admin';
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // General section state
  const [timezone, setTimezone] = useState('UTC');
  const [assistantName, setAssistantName] = useState('Webbee');
  const [assistantAvatar, setAssistantAvatar] = useState('');
  const [generalLoading, setGeneralLoading] = useState(true);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const pendingNameRef = useRef<string | null>(null);

  // Current user ID (for AIProviderSection)
  const [userId, setUserId] = useState('');

  // Nickname
  const [nickname, setNickname] = useState('');
  const [nicknameInput, setNicknameInput] = useState('');
  const [nicknameSaving, setNicknameSaving] = useState(false);
  const [nicknameError, setNicknameError] = useState('');

  const showToast = useCallback((msg: string, duration = 2000) => {
    setToast(msg);
    setTimeout(() => setToast(null), duration);
  }, []);

  const loadSettings = useCallback(() => {
    fetch('/api/settings')
      .then(r => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.json();
      })
      .then(data => {
        setSettings({
          confirmation_enabled: data.confirmation_enabled ?? DEFAULTS.confirmation_enabled,
          confirmation_categories: data.confirmation_categories ?? DEFAULTS.confirmation_categories,
          confirmation_timeout: data.confirmation_timeout ?? DEFAULTS.confirmation_timeout,
          retry_limit: data.retry_limit ?? DEFAULTS.retry_limit,
          role_policy: data.role_policy ?? null,
          can_toggle: data.can_toggle ?? true,
          routing_context: data.routing_context ?? DEFAULTS.routing_context,
          max_tool_rounds: data.max_tool_rounds ?? DEFAULTS.max_tool_rounds,
          max_response_tokens: data.max_response_tokens ?? DEFAULTS.max_response_tokens,
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  // Load settings
  useEffect(() => { loadSettings(); }, [loadSettings]);

  // Load user attributes (timezone, assistant_name) and resolve userId
  useEffect(() => {
    fetch('/api/me/attributes')
      .then(r => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.json();
      })
      .then(data => {
        const attrs = data.attributes || {};
        if (attrs.timezone) { setTimezone(attrs.timezone); try { localStorage.setItem('imperal:user:timezone', attrs.timezone); } catch {} window.dispatchEvent(new CustomEvent('imperal:timezone-changed', { detail: { timezone: attrs.timezone } })); }
        // assistant_name no longer from user attributes, loaded from platform config below
      })
      .catch(() => {})
      .finally(() => setGeneralLoading(false));

    // Load system assistant name + avatar from platform config
    fetch('/api/admin/platform-config')
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.assistant_name) setAssistantName(data.assistant_name);
        if (data?.assistant_avatar) setAssistantAvatar(data.assistant_avatar);
      })
      .catch(() => {});

    // Load nickname
    fetch('/api/me/nickname')
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data?.nickname) { setNickname(data.nickname); setNicknameInput(data.nickname); } })
      .catch(() => {});

    // Resolve userId from /api/auth/me
    fetch('/api/auth/me')
      .then(r => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.json();
      })
      .then(data => {
        const id = data.imperal_id || data.user_id || data.uid || '';
        if (id) setUserId(id);
      })
      .catch(() => {});
  }, []);

  // Listen for settings changes from SystemTray (GlobalNav)
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail && 'confirmation_enabled' in detail) {
        setSettings(prev => ({ ...prev, confirmation_enabled: detail.confirmation_enabled }));
      }
    };
    window.addEventListener('imperal:settings-changed', handler);
    return () => window.removeEventListener('imperal:settings-changed', handler);
  }, []);

  // SSE: refresh settings when config changes from another source
  useEvent('config', useCallback(() => {
    loadSettings();
  }, [loadSettings]));

  const save = useCallback(async (patch: Partial<Settings>) => {
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error(`${res.status}`);
      const data = await res.json();
      const updated = {
        confirmation_enabled: data.confirmation_enabled,
        confirmation_categories: data.confirmation_categories,
        confirmation_timeout: data.confirmation_timeout,
        retry_limit: data.retry_limit,
        role_policy: data.role_policy,
        can_toggle: data.can_toggle,
        routing_context: data.routing_context,
        max_tool_rounds: data.max_tool_rounds,
        max_response_tokens: data.max_response_tokens,
      };
      setSettings(prev => ({
        ...prev,
        confirmation_enabled: updated.confirmation_enabled ?? prev.confirmation_enabled,
        confirmation_categories: updated.confirmation_categories ?? prev.confirmation_categories,
        confirmation_timeout: updated.confirmation_timeout ?? prev.confirmation_timeout,
        retry_limit: updated.retry_limit ?? prev.retry_limit,
        role_policy: updated.role_policy ?? prev.role_policy,
        can_toggle: updated.can_toggle ?? prev.can_toggle,
        routing_context: updated.routing_context ?? prev.routing_context,
        max_tool_rounds: updated.max_tool_rounds ?? prev.max_tool_rounds,
        max_response_tokens: updated.max_response_tokens ?? prev.max_response_tokens,
      }));
      // Notify other components (GlobalNav/SystemTray) about the change
      if ('confirmation_enabled' in patch) {
        window.dispatchEvent(new CustomEvent('imperal:settings-changed', {
          detail: { confirmation_enabled: updated.confirmation_enabled ?? patch.confirmation_enabled },
        }));
      }
      showToast('Saved');
    } catch {
      showToast('Failed to save');
    }
    setSaving(false);
  }, [showToast]);

  const saveTimezone = useCallback(async (tz: string) => {
    setTimezone(tz);
    try {
      const res = await fetch('/api/me/timezone', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ timezone: tz }),
      });
      if (!res.ok) throw new Error(`${res.status}`);
      // Sync localStorage so SystemClock picks up the change immediately
      try { localStorage.setItem('imperal:user:timezone', tz); } catch {}
      // Invalidate nav cache so GlobalNav fetches fresh timezone on next load
      try { localStorage.removeItem('imperal:nav:data'); } catch {}
      // Notify SystemTray/SystemClock about the timezone change
      window.dispatchEvent(new CustomEvent('imperal:timezone-changed', { detail: { timezone: tz } }));
      showToast('Saved');
    } catch {
      showToast('Failed to save timezone');
    }
  }, [showToast]);

  const saveAssistantName = useCallback(async (name: string) => {
    const trimmed = name.trim();
    if (!trimmed || !isAdmin) return;
    pendingNameRef.current = null;
    try {
      const res = await fetch('/api/admin/platform-config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assistant_name: trimmed }),
      });
      if (!res.ok) throw new Error(`${res.status}`);
      showToast('Saved');
    } catch {
      showToast('Failed to save assistant name');
    }
  }, [showToast, isAdmin]);

  const saveAssistantAvatar = useCallback(async (file: File) => {
    if (!isAdmin) return;
    // Convert to base64 data URL (small images only, <200KB)
    if (file.size > 200_000) { showToast('SVG too large (max 200KB)'); return; }
    if (!file.name.endsWith('.svg') && file.type !== 'image/svg+xml') { showToast('Only SVG files allowed'); return; }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      try {
        const res = await fetch('/api/admin/platform-config', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ assistant_avatar: dataUrl }),
        });
        if (!res.ok) throw new Error(`${res.status}`);
        setAssistantAvatar(dataUrl);
        showToast('Avatar saved');
      } catch {
        showToast('Failed to save avatar');
      }
    };
    reader.readAsDataURL(file);
  }, [showToast, isAdmin]);

  const policyEnforced = settings.role_policy === 'enforced';
  const policyDisabled = settings.role_policy === 'disabled';
  const canToggle = settings.can_toggle && !policyEnforced && !policyDisabled;

  function toggleEnabled() {
    if (!canToggle) return;
    const next = !settings.confirmation_enabled;
    setSettings(prev => ({ ...prev, confirmation_enabled: next }));
    save({ confirmation_enabled: next });
  }

  function toggleCategory(cat: 'destructive' | 'write') {
    const next = { ...settings.confirmation_categories, [cat]: !settings.confirmation_categories[cat] };
    setSettings(prev => ({ ...prev, confirmation_categories: next }));
    save({ confirmation_categories: next });
  }

  function changeTimeout(val: number) {
    setSettings(prev => ({ ...prev, confirmation_timeout: val }));
    save({ confirmation_timeout: val });
  }

  function changeRetryLimit(val: number) {
    setSettings(prev => ({ ...prev, retry_limit: val }));
    save({ retry_limit: val });
  }

  function changeRoutingContext(val: number) {
    setSettings(prev => ({ ...prev, routing_context: val }));
    save({ routing_context: val });
  }

  function changeMaxToolRounds(val: number) {
    setSettings(prev => ({ ...prev, max_tool_rounds: val }));
    save({ max_tool_rounds: val });
  };
  const onResponseTokensChange = (val: number) => {
    setSettings(prev => ({ ...prev, max_response_tokens: val }));
    save({ max_response_tokens: val });
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full bg-app">
        <div className="animate-spin w-6 h-6 border-2 border-gray-700 border-t-blue-500 rounded-full" />
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-app text-body">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <h1 className="text-xl font-semibold mb-6">Settings</h1>

        {/* Toast */}
        {toast && (
          <div className={`mb-4 px-3 py-2 rounded-lg text-xs font-medium ${
            toast === 'Saved' ? 'bg-green-900/50 text-green-300 border border-green-800/50'
              : 'bg-red-900/50 text-red-300 border border-red-800/50'
          }`}>
            {toast}
          </div>
        )}

        {/* Profile Section */}
        <section className="mb-8">
          <h2 className="text-sm font-medium text-gray-300 uppercase tracking-wider mb-4">Profile</h2>
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-4">
            <div>
              <span className="text-sm text-gray-200">Nickname</span>
              <p className="text-xs text-gray-500 mt-0.5 mb-2">
                Unique handle used in your marketplace profile URL. 3-30 chars, lowercase letters, digits, hyphens, underscores.
              </p>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1">
                  <span className="text-sm text-gray-500">@</span>
                  <input
 type="text"
 value={nicknameInput}
 onChange={e => { setNicknameInput(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '')); setNicknameError(''); }}
 placeholder="your-nickname"
 maxLength={30}
 className="field-chrome w-48 border rounded-lg px-3 py-1.5 text-sm text-body focus:outline-none focus:border-blue-500 transition-colors"
 />
                </div>
                <button
                  disabled={nicknameSaving || nicknameInput === nickname || nicknameInput.length < 3}
                  onClick={async () => {
                    setNicknameSaving(true);
                    setNicknameError('');
                    try {
                      const res = await fetch('/api/me/nickname', {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ nickname: nicknameInput }),
                      });
                      const data = await res.json();
                      if (res.ok) {
                        setNickname(data.nickname);
                        showToast('Saved');
                      } else {
                        setNicknameError(data.detail || 'Failed');
                      }
                    } catch {
                      setNicknameError('Network error');
                    } finally { setNicknameSaving(false); }
                  }}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-xs font-medium text-white transition-colors"
                >
                  {nicknameSaving ? '...' : 'Save'}
                </button>
              </div>
              {nicknameError && <p className="text-xs text-red-400 mt-1">{nicknameError}</p>}
              {nickname && (
                <p className="text-xs text-gray-600 mt-1">
                  Your profile: panel.imperal.io/marketplace/developer/{nickname}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* General Section */}
        <section className="mb-8">
          <h2 className="text-sm font-medium text-gray-300 uppercase tracking-wider mb-4">General</h2>
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 space-y-4">
            {generalLoading ? (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <div className="animate-spin w-4 h-4 border-2 border-gray-700 border-t-blue-500 rounded-full" />
                Loading...
              </div>
            ) : (
              <>
                {/* Timezone */}
                <div>
                  <span className="text-sm text-gray-200">Timezone</span>
                  <p className="text-xs text-gray-500 mt-0.5 mb-2">
                    Used for automation scheduling and timestamps
                  </p>
                  <select
                    value={timezone}
                    onChange={e => saveTimezone(e.target.value)}
                    className="w-full sm:w-64 bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 focus:outline-none focus:border-blue-500 transition-colors"
                  >
                    {TIMEZONE_OPTIONS.map(tz => (
                      <option key={tz} value={tz}>{tz.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </div>

                {/* Separator */}
                <div className="border-t border-gray-800" />

                {/* System Assistant */}
                <div>
                  <span className="text-sm text-gray-200">System Assistant</span>
                  <p className="text-xs text-gray-500 mt-0.5 mb-2">
                    {isAdmin ? 'Name and avatar visible to all users' : 'Platform assistant identity (admin-managed)'}
                  </p>
                  <div className="flex items-center gap-3">
                    {/* Avatar */}
                    <div className="relative shrink-0">
                      <AssistantAvatar src={assistantAvatar} name={assistantName} size={40} border />
                      {isAdmin && (
                        <label className="absolute -bottom-1 -right-1 w-5 h-5 bg-gray-700 hover:bg-gray-600 rounded-full flex items-center justify-center cursor-pointer transition-colors border border-gray-600">
                          <svg className="w-2.5 h-2.5 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                          </svg>
                          <input type="file" accept="image/svg+xml" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) saveAssistantAvatar(f); }} />
                        </label>
                      )}
                    </div>
                    {/* Name */}
                    <input
 ref={nameInputRef}
 type="text"
 value={assistantName}
 readOnly={!isAdmin}
 onChange={e => {
 if (!isAdmin) return;
 setAssistantName(e.target.value);
 pendingNameRef.current = e.target.value;
 }}
 onBlur={() => {
 if (isAdmin && pendingNameRef.current !== null) {
 saveAssistantName(pendingNameRef.current);
 }
 }}
 onKeyDown={e => {
 if (e.key === 'Enter') {
 e.preventDefault();
 nameInputRef.current?.blur();
 }
 }}
 maxLength={50}
 className={`field-chrome w-full sm:w-56 border rounded-lg px-3 py-1.5 text-sm text-body transition-colors ${isAdmin ? 'focus:outline-none focus:border-blue-500' : 'cursor-default opacity-80'}`}
 />
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Action Safety Section */}
        <section className="mb-8">
          <h2 className="text-sm font-medium text-gray-300 uppercase tracking-wider mb-4">Action Safety</h2>

          <div className="space-y-4 bg-gray-900 border border-gray-800 rounded-xl p-4">
            {/* 2-Step Confirmation toggle */}
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-200">2-Step Confirmation</span>
                  {policyEnforced && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-900/50 text-blue-300 border border-blue-800/50">
                      Enforced by role
                    </span>
                  )}
                  {policyDisabled && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-800 text-gray-500 border border-gray-700/50">
                      Disabled by role
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Require confirmation before executing write or destructive actions
                </p>
              </div>
              <button
                onClick={toggleEnabled}
                disabled={!canToggle || saving}
                title={
                  policyEnforced ? 'Your role requires 2-step confirmation'
                    : policyDisabled ? 'Your role does not allow 2-step confirmation'
                    : settings.confirmation_enabled ? 'Click to disable' : 'Click to enable'
                }
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  !canToggle ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                } ${settings.confirmation_enabled ? 'bg-blue-600' : 'bg-gray-600'}`}
              >
                <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
                  settings.confirmation_enabled ? 'translate-x-5' : 'translate-x-0.5'
                }`} />
              </button>
            </div>

            {/* Categories */}
            <div className={`space-y-3 pl-2 border-l-2 border-gray-800 ml-1 ${
              !settings.confirmation_enabled ? 'opacity-40 pointer-events-none' : ''
            }`}>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm text-gray-300">Destructive actions</span>
                  <p className="text-xs text-gray-600">delete, suspend, remove, etc.</p>
                </div>
                <button
                  onClick={() => toggleCategory('destructive')}
                  disabled={saving || !settings.confirmation_enabled}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    !settings.confirmation_enabled ? 'cursor-not-allowed' : 'cursor-pointer'
                  } ${settings.confirmation_categories.destructive ? 'bg-red-600' : 'bg-gray-600'}`}
                >
                  <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
                    settings.confirmation_categories.destructive ? 'translate-x-5' : 'translate-x-0.5'
                  }`} />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm text-gray-300">Write actions</span>
                  <p className="text-xs text-gray-600">send email, create note, update, etc.</p>
                </div>
                <button
                  onClick={() => toggleCategory('write')}
                  disabled={saving || !settings.confirmation_enabled}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                    !settings.confirmation_enabled ? 'cursor-not-allowed' : 'cursor-pointer'
                  } ${settings.confirmation_categories.write ? 'bg-yellow-600' : 'bg-gray-600'}`}
                >
                  <span className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
                    settings.confirmation_categories.write ? 'translate-x-5' : 'translate-x-0.5'
                  }`} />
                </button>
              </div>
            </div>

            {/* Separator */}
            <div className="border-t border-gray-800 my-2" />

            {/* Retry limit */}
            <div className={`${!settings.confirmation_enabled ? 'opacity-40 pointer-events-none' : ''}`}>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="text-sm text-gray-300">Retry limit</span>
                  <p className="text-xs text-gray-600">Max retries on cancelled confirmation</p>
                </div>
                <span className="text-sm font-mono text-gray-200 tabular-nums w-6 text-center">{settings.retry_limit}</span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                value={settings.retry_limit}
                onChange={e => changeRetryLimit(Number(e.target.value))}
                disabled={saving || !settings.confirmation_enabled}
                className="w-full h-1.5 bg-gray-700 rounded-full appearance-none cursor-pointer accent-blue-600"
              />
              <div className="flex justify-between text-[10px] text-gray-600 mt-0.5">
                <span>0</span><span>5</span>
              </div>
            </div>

            {/* Confirmation timeout */}
            <div className={`${!settings.confirmation_enabled ? 'opacity-40 pointer-events-none' : ''}`}>
              <span className="text-sm text-gray-300">Confirmation timeout</span>
              <p className="text-xs text-gray-600 mb-2">How long before unconfirmed actions expire</p>
              <div className="flex gap-1.5">
                {TIMEOUT_OPTIONS.map(opt => (
                  <button
                    key={opt.value}
                    onClick={() => changeTimeout(opt.value)}
                    disabled={saving || !settings.confirmation_enabled}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                      settings.confirmation_timeout === opt.value
                        ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                        : 'border-gray-700 text-gray-400 hover:border-gray-600 hover:text-gray-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Notifications Section */}
        <NotificationsSection />

        {/* AI Behavior Section */}
        <section className="mb-8">
          <h2 className="text-sm font-medium text-gray-300 uppercase tracking-wider mb-4">AI Behavior</h2>

          <div className="space-y-4 bg-gray-900 border border-gray-800 rounded-xl p-4">
            <p className="text-xs text-zinc-500">Control how the AI assistant processes your messages</p>

            {/* Routing Context */}
            <div className="flex items-center justify-between">
              <div>
                <span className="text-sm text-gray-300">Routing Context</span>
                <p className="text-xs text-gray-600">Messages sent to AI for routing decisions (more = better context, slower)</p>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={4}
                  max={20}
                  value={settings.routing_context}
                  onChange={e => changeRoutingContext(Number(e.target.value))}
                  disabled={saving}
                  className="w-24 h-1.5 bg-gray-700 rounded-full appearance-none cursor-pointer accent-blue-600"
                />
                <span className="text-xs text-gray-400 w-6 text-right tabular-nums">{settings.routing_context}</span>
              </div>
            </div>

            {/* Separator */}
            <div className="border-t border-gray-800" />

            {/* Max Tool Rounds */}
            <div className="flex items-center justify-between">
              <div>
                <span className="text-sm text-gray-300">Max Tool Rounds</span>
                <p className="text-xs text-gray-600">Maximum LLM rounds per request (more = complex tasks possible, costs more)</p>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={3}
                  max={20}
                  value={settings.max_tool_rounds}
                  onChange={e => changeMaxToolRounds(Number(e.target.value))}
                  disabled={saving}
                  className="w-24 h-1.5 bg-gray-700 rounded-full appearance-none cursor-pointer accent-blue-600"
                />
                <span className="text-xs text-gray-400 w-6 text-right tabular-nums">{settings.max_tool_rounds}</span>
              </div>
            </div>

            {/* Max Response Tokens */}
            <div>
              <label className="block text-sm text-gray-400 mb-2">Response Length (tokens)</label>
              <p className="text-xs text-gray-500 mb-2">Maximum tokens for AI response generation. Higher = more detailed answers.</p>
              <div className="flex items-center gap-3">
                <input
                  type="range" min={256} max={4096} step={128}
                  value={settings.max_response_tokens}
                  onChange={e => onResponseTokensChange(Number(e.target.value))}
                  className="flex-1 accent-blue-500"
                />
                <span className="text-xs text-gray-400 w-10 text-right tabular-nums">{settings.max_response_tokens}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Voice Section */}
        <VoiceSettings />

        {/* AI Provider Section */}
        <AIProviderSection userId={userId} />

        <SecuritySessionsSection />


      </div>
    </div>
  );
}
