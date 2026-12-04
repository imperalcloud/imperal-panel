'use client';

import { useState, useEffect, useCallback } from 'react';
import { useEvent } from '@/lib/use-events';
import Badge from '@/components/ui/Badge';
import CardList from '@/components/ui/CardList';
import SlideOver from '@/components/ui/SlideOver';
import Modal from '@/components/ui/Modal';
import LoadingSkeleton from '@/components/ui/LoadingSkeleton';
import DynamicScopeBuilder from '@/components/ui/DynamicScopeBuilder';
import { useToast } from '@/components/ui/Toast';

interface Props {
  refreshKey?: number;
  focusTarget?: string | null;
  onRefresh: () => void;
}

export default function UsersTab({ focusTarget, onRefresh, refreshKey }: Props) {
  const { toast } = useToast();
  const [users, setUsers] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sseRefresh, setSseRefresh] = useState(0);

  // SSE: live refresh on user changes
  useEvent('user', useCallback(() => {
    setSseRefresh(n => n + 1);
  }, []));


  // Selection + edit state
  const [selected, setSelected] = useState<any>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', role: 'user' });
  const [editScopes, setEditScopes] = useState<string[]>([]);
  const [editRole, setEditRole] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editAttrs, setEditAttrs] = useState<Record<string, string>>({});
  // Per-user limits override (stored in user attributes)
  const [editUserActionLimit, setEditUserActionLimit] = useState<string>('');
  const [editUserTaskLimit, setEditUserTaskLimit] = useState<string>('');
  const [editUserContextWindow, setEditUserContextWindow] = useState<string>('');
  const [newAttrKey, setNewAttrKey] = useState('');
  const [newAttrVal, setNewAttrVal] = useState('');
  const [saving, setSaving] = useState(false);
  const [effectiveScopes, setEffectiveScopes] = useState<string[]>([]);

  // Extensions state
  const [userExtensions, setUserExtensions] = useState<any[]>([]);
  const [allExtensions, setAllExtensions] = useState<any[]>([]);
  const [loadingExts, setLoadingExts] = useState(false);
  const [togglingExt, setTogglingExt] = useState<string | null>(null);

  // Inline edit state (card expanded)
  const [inlineRole, setInlineRole] = useState<Record<string, string>>({});
  const [inlineActive, setInlineActive] = useState<Record<string, boolean>>({});
  const [inlineSaving, setInlineSaving] = useState<string | null>(null);

  // Scopes SlideOver (from card expanded)
  const [scopesTarget, setScopesTarget] = useState<any>(null);
  const [scopesEditScopes, setScopesEditScopes] = useState<string[]>([]);
  const [scopesSaving, setScopesSaving] = useState(false);

  // Card-expanded extensions per user
  const [cardExts, setCardExts] = useState<Record<string, any[]>>({});
  const [cardAllExts, setCardAllExts] = useState<any[]>([]);
  const [cardExtsLoading, setCardExtsLoading] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch('/api/admin/users').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/admin/roles').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/admin/extensions').then(r => r.ok ? r.json() : null).catch(() => null),
    ]).then(([u, r, exts]) => {
      if (u) setUsers(Array.isArray(u) ? u : u?.items || []);
      if (r) setRoles(Array.isArray(r) ? r : []);
      const apps = exts ? (Array.isArray(exts) ? exts : exts?.apps || []) : null;
      if (apps) setCardAllExts(apps);
      setLoading(false);
    });
  }, [refreshKey, sseRefresh]);

  // Load extensions for a user card
  const loadCardExts = useCallback(async (userId: string) => {
    if (cardExts[userId]) return;
    setCardExtsLoading(userId);
    try {
      const res = await fetch(`/api/admin/users/${userId}/extensions`).then(r => r.ok ? r.json() : []).catch(() => []);
      const list = Array.isArray(res) ? res : res?.extensions || [];
      setCardExts(prev => ({ ...prev, [userId]: list }));
    } catch { /* ignore */ }
    setCardExtsLoading(null);
  }, [cardExts]);

  const selectUser = useCallback(async (u: any) => {
    setSelected(u);
    setEditScopes([...(u.scopes || [])]);
    setEditRole(u.role);
    setEditActive(u.is_active);
    setEditAttrs({ ...(u.attributes || {}) });
    setEditUserActionLimit(u.attributes?.monthly_action_limit?.toString() ?? '');
    setEditUserTaskLimit(u.attributes?.max_concurrent_tasks?.toString() ?? '');
    setEditUserContextWindow(u.attributes?.context_window?.toString() ?? '');
    setEffectiveScopes([]);
    setUserExtensions([]);
    setAllExtensions([]);
    setLoadingExts(true);
    try {
      const [scopeRes, userExtRes, allExtRes] = await Promise.all([
        fetch(`/api/admin/users/${u.imperal_id || u.id}/effective-scopes`).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`/api/admin/users/${u.imperal_id || u.id}/extensions`).then(r => r.ok ? r.json() : []).catch(() => []),
        fetch('/api/admin/extensions').then(r => r.ok ? r.json() : null).catch(() => null),
      ]);
      if (scopeRes) {
        setEffectiveScopes(Array.isArray(scopeRes) ? scopeRes : scopeRes.scopes || []);
      }
      setUserExtensions(Array.isArray(userExtRes) ? userExtRes : userExtRes?.extensions || []);
      const apps = Array.isArray(allExtRes) ? allExtRes : allExtRes?.apps || [];
      setAllExtensions(apps);
    } catch { /* ignore */ }
    setLoadingExts(false);
  }, []);

  const createUser = async () => {
    if (!form.email || !form.password) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        toast('User created');
        setShowCreate(false);
        setForm({ email: '', password: '', role: 'user' });
        onRefresh();
      } else {
        const err = await res.json().catch(() => ({}));
        toast(err.detail || 'Failed to create user', 'error');
      }
    } catch { toast('Network error', 'error'); }
    setSaving(false);
  };

  const saveUser = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${selected.imperal_id || selected.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          role: editRole, 
          scopes: editScopes, 
          attributes: {
            ...editAttrs,
            ...(editUserActionLimit !== '' ? { monthly_action_limit: parseInt(editUserActionLimit) || null } : {}),
            ...(editUserTaskLimit !== '' ? { max_concurrent_tasks: parseInt(editUserTaskLimit) || null } : {}),
            ...(editUserContextWindow !== '' ? { context_window: parseInt(editUserContextWindow) || null } : {}),
          }, 
          is_active: editActive 
        }),
      });
      if (res.ok) { toast('User updated'); setSelected(null); onRefresh(); }
      else { const err = await res.json().catch(() => ({})); toast(err.detail || err.error || 'Failed to save user', 'error'); }
    } catch { toast('Network error', 'error'); }
    setSaving(false);
  };

  const deactivateUser = async (u?: any) => {
    const target = u || selected;
    if (!target) return;
    try {
      const res = await fetch(`/api/admin/users/${target.imperal_id || target.id}`, { method: 'DELETE' });
      if (res.ok) { toast('User deactivated'); if (selected) setSelected(null); onRefresh(); }
      else { const err = await res.json().catch(() => ({})); toast(err.detail || err.error || 'Failed to deactivate', 'error'); }
    } catch { toast('Network error', 'error'); }
  };

  const addAttribute = () => {
    if (newAttrKey.trim()) {
      setEditAttrs({ ...editAttrs, [newAttrKey.trim()]: newAttrVal.trim() });
      setNewAttrKey('');
      setNewAttrVal('');
    }
  };

  const removeAttribute = (key: string) => {
    const next = { ...editAttrs };
    delete next[key];
    setEditAttrs(next);
  };

  const toggleExtension = async (ext: any, currentlyEnabled: boolean, isRoleDefault: boolean) => {
    if (!selected || isRoleDefault) return;
    setTogglingExt(ext.app_id);
    try {
      if (currentlyEnabled) {
        // Currently enabled, clicking OFF = disable
        const res = await fetch(`/api/admin/users/${selected.imperal_id || selected.id}/extensions/disable`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ app_id: ext.app_id }),
        });
        if (res.ok) {
          toast(`Disabled ${ext.display_name || ext.app_id}`);
          setUserExtensions(prev => prev.map(e => e.app_id === ext.app_id ? { ...e, enabled: false } : e));
        } else {
          const err = await res.json().catch(() => ({}));
          toast(err.detail || 'Failed to disable', 'error');
        }
      } else {
        // Currently disabled, clicking ON = re-enable
        const res = await fetch(`/api/admin/users/${selected.imperal_id || selected.id}/extensions/disable?app_id=${ext.app_id}`, { method: 'DELETE' });
        if (res.ok) {
          toast(`Enabled ${ext.display_name || ext.app_id}`);
          setUserExtensions(prev => prev.map(e => e.app_id === ext.app_id ? { ...e, enabled: true } : e));
        } else {
          const err = await res.json().catch(() => ({}));
          toast(err.detail || 'Failed to enable', 'error');
        }
      }
    } catch { toast('Network error', 'error'); }
    setTogglingExt(null);
  };

  // Inline role/status save from card
  const inlineSave = async (u: any) => {
    const newRole = inlineRole[u.imperal_id] ?? u.role;
    const newActive = inlineActive[u.imperal_id] ?? u.is_active;
    setInlineSaving(u.imperal_id);
    try {
      const res = await fetch(`/api/admin/users/${u.imperal_id || u.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole, is_active: newActive }),
      });
      if (res.ok) { toast('User updated'); onRefresh(); }
      else { const err = await res.json().catch(() => ({})); toast(err.detail || err.error || 'Failed to save', 'error'); }
    } catch { toast('Network error', 'error'); }
    setInlineSaving(null);
  };

  // Inline toggle extension from card
  const cardToggleExt = async (userId: string, ext: any, currentlyEnabled: boolean) => {
    setTogglingExt(ext.app_id);
    try {
      if (currentlyEnabled) {
        // Currently enabled, disable extension for user
        const res = await fetch(`/api/admin/users/${userId}/extensions/disable`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ app_id: ext.app_id }),
        });
        if (res.ok) {
          toast(`Disabled ${ext.display_name || ext.app_id}`);
          setCardExts(prev => ({ ...prev, [userId]: (prev[userId] || []).map(e => e.app_id === ext.app_id ? { ...e, enabled: false } : e) }));
        } else {
          const err = await res.json().catch(() => ({}));
          toast(err.detail || err.error || 'Failed to disable', 'error');
        }
      } else {
        // Currently disabled, re-enable extension for user
        const res = await fetch(`/api/admin/users/${userId}/extensions/disable?app_id=${ext.app_id}`, { method: 'DELETE' });
        if (res.ok) {
          toast(`Enabled ${ext.display_name || ext.app_id}`);
          setCardExts(prev => ({ ...prev, [userId]: (prev[userId] || []).map(e => e.app_id === ext.app_id ? { ...e, enabled: true } : e) }));
        } else {
          const err = await res.json().catch(() => ({}));
          toast(err.detail || err.error || 'Failed to enable', 'error');
        }
      }
    } catch { toast('Network error', 'error'); }
    setTogglingExt(null);
  };

  // Save scopes from SlideOver
  const saveScopesTarget = async () => {
    if (!scopesTarget) return;
    setScopesSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${scopesTarget.imperal_id || scopesTarget.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scopes: scopesEditScopes }),
      });
      if (res.ok) { toast('Scopes updated'); setScopesTarget(null); onRefresh(); }
      else { const err = await res.json().catch(() => ({})); toast(err.detail || err.error || 'Failed to save scopes', 'error'); }
    } catch { toast('Network error', 'error'); }
    setScopesSaving(false);
  };

  if (loading) return <LoadingSkeleton lines={6} />;

  const userExtMap = new Map(userExtensions.map(e => [e.app_id, e]));

  const roleColors: Record<string, string> = {
    admin: 'bg-purple-600',
    platform_admin: 'bg-red-600',
    user: 'bg-zinc-600',
    viewer: 'bg-zinc-700',
  };

  return (
    <div className="h-full flex flex-col">
      <CardList
        items={users}
        getId={(u) => u.imperal_id || u.id}
        searchFn={(u, q) => {
          const lq = q.toLowerCase();
          return (u.email?.toLowerCase().includes(lq) ||
            u.display_name?.toLowerCase().includes(lq) ||
            u.imperal_id?.toLowerCase().includes(lq)) ?? false;
        }}
        filterOptions={[
          {
            key: 'role',
            label: 'All Roles',
            values: roles.map(r => ({ value: r.name, label: r.display_name || r.name })),
          },
          {
            key: 'status',
            label: 'All Status',
            values: [
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ],
          },
        ]}
        filterFn={(u, filters) => {
          if (filters.role && u.role !== filters.role) return false;
          if (filters.status === 'active' && !u.is_active) return false;
          if (filters.status === 'inactive' && u.is_active) return false;
          return true;
        }}
        focusId={focusTarget}
        createLabel="New User"
        onCreate={() => setShowCreate(true)}
        emptyMessage="No users match filters"
        renderCollapsed={(u) => (
          <div className="flex items-center gap-2 min-w-0">
            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0 ${roleColors[u.role] || 'bg-blue-600'}`}>
              {(u.email || '??').slice(0, 2).toUpperCase()}
            </div>
            <span className="text-sm text-zinc-200 truncate min-w-0">{u.email}</span>
            <Badge label={u.role} size="sm" />
            <span className={`w-2 h-2 rounded-full flex-shrink-0 ${u.is_active ? 'bg-green-500' : 'bg-red-500'}`} />
          </div>
        )}
        renderExpanded={(u) => {
          const currentRole = inlineRole[u.imperal_id] ?? u.role;
          const currentActive = inlineActive[u.imperal_id] ?? u.is_active;
          const isSaving = inlineSaving === u.imperal_id;
          const uExts = cardExts[u.imperal_id];
          const uExtMap = new Map((uExts || []).map((e: any) => [e.app_id, e]));

          // Auto-load extensions when expanded
          if (!uExts && cardExtsLoading !== u.imperal_id) {
            loadCardExts(u.imperal_id || u.id);
          }

          return (
            <div className="space-y-3 pt-2">
              {/* Row 1: Role + Status */}
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 flex-1">
                  <label className="text-xs text-zinc-500">Role:</label>
                  <select
                    value={currentRole}
                    onChange={e => {
                      setInlineRole(prev => ({ ...prev, [u.imperal_id]: e.target.value }));
                      // Immediate save
                      const newRole = e.target.value;
                      fetch(`/api/admin/users/${u.imperal_id || u.id}`, {
                        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ role: newRole }),
                      }).then(async r => { if (r.ok) { toast('Role updated'); onRefresh(); } else { const err = await r.json().catch(() => ({})); toast(err.detail || err.error || 'Failed to update role', 'error'); } })
                        .catch(() => toast('Network error', 'error'));
                    }}
                    className="px-2 py-1 bg-zinc-800 border border-zinc-700 rounded text-xs text-zinc-300 focus:border-blue-500 focus:outline-none"
                  >
                    {roles.map(r => <option key={r.name} value={r.name}>{r.display_name || r.name}</option>)}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-zinc-500">Active:</label>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={currentActive}
                      onChange={e => {
                        const newActive = e.target.checked;
                        setInlineActive(prev => ({ ...prev, [u.imperal_id]: newActive }));
                        fetch(`/api/admin/users/${u.imperal_id || u.id}`, {
                          method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ is_active: newActive }),
                        }).then(async r => { if (r.ok) { toast('Status updated'); onRefresh(); } else { const err = await r.json().catch(() => ({})); toast(err.detail || err.error || 'Failed to update status', 'error'); } })
                          .catch(() => toast('Network error', 'error'));
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-8 h-4 bg-zinc-700 rounded-full peer peer-checked:bg-blue-600 peer-checked:after:translate-x-4 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all" />
                  </label>
                </div>
              </div>

              {/* Row 2: Scopes */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-zinc-500">Scopes: {(u.scopes || []).length}</span>
                {(u.scopes || []).slice(0, 3).map((s: string) => (
                  <span key={s} className="px-1.5 py-0.5 bg-zinc-800 border border-zinc-700/50 rounded text-[10px] text-zinc-400 font-mono">{s}</span>
                ))}
                {(u.scopes || []).length > 3 && <span className="text-[10px] text-zinc-600">+{(u.scopes || []).length - 3}</span>}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setScopesTarget(u);
                    setScopesEditScopes([...(u.scopes || [])]);
                  }}
                  className="text-[10px] text-blue-400 hover:text-blue-300 ml-1"
                >
                  Edit scopes &rarr;
                </button>
              </div>

              {/* Row 3: Extensions */}
              <div className="space-y-1">
                <span className="text-xs text-zinc-500">Extensions:</span>
                {cardExtsLoading === u.imperal_id ? (
                  <div className="text-[10px] text-zinc-600 animate-pulse">Loading...</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {cardAllExts.map(ext => {
                      const userExt = uExtMap.get(ext.app_id);
                      const hasAccess = userExt?.has_access !== false && userExt?.enabled !== false;
                      const isEnabled = userExt?.enabled !== false;
                      const isRoleDefault = userExt?.source === 'role_default';
                      const isToggling = togglingExt === ext.app_id;

                      return (
                        <label
                          key={ext.app_id}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] cursor-pointer transition-colors ${
                            hasAccess && isEnabled ? 'bg-blue-900/30 border border-blue-800/50 text-blue-300' : 'bg-zinc-800 border border-zinc-700/50 text-zinc-500'
                          } ${isRoleDefault ? 'cursor-not-allowed opacity-60' : ''}`}
                          onClick={e => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={hasAccess && isEnabled}
                            disabled={isToggling || isRoleDefault}
                            onChange={() => cardToggleExt(u.imperal_id || u.id, ext, isEnabled)}
                            className="w-2.5 h-2.5 rounded border-zinc-600 bg-zinc-700 text-blue-500"
                          />
                          {ext.display_name || ext.app_id}
                          {isRoleDefault && <span className="text-zinc-600">(role)</span>}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Row 3b: Limits override */}
              {(u.attributes?.monthly_action_limit || u.attributes?.max_concurrent_tasks || u.attributes?.context_window) && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-zinc-500">Limits:</span>
                  {u.attributes?.monthly_action_limit && (
                    <span className="px-1.5 py-0.5 bg-yellow-900/20 border border-yellow-800/30 rounded text-[10px] text-yellow-400">
                      Actions: {u.attributes.monthly_action_limit}/mo (override)
                    </span>
                  )}
                  {u.attributes?.max_concurrent_tasks && (
                    <span className="px-1.5 py-0.5 bg-yellow-900/20 border border-yellow-800/30 rounded text-[10px] text-yellow-400">
                      Tasks: {u.attributes.max_concurrent_tasks} (override)
                    </span>
                  )}
                  {u.attributes?.context_window && (
                    <span className="px-1.5 py-0.5 bg-yellow-900/20 border border-yellow-800/30 rounded text-[10px] text-yellow-400">
                      History: {u.attributes.context_window} msgs (override)
                    </span>
                  )}
                </div>
              )}

              {/* Row 4: Actions */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={(e) => { e.stopPropagation(); selectUser(u); }}
                  className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                >
                  Full profile &rarr;
                </button>
                {u.is_active && (
                  <button
                    onClick={(e) => { e.stopPropagation(); deactivateUser(u); }}
                    className="text-xs text-red-500/70 hover:text-red-400 transition-colors ml-auto"
                  >
                    Deactivate
                  </button>
                )}
              </div>
            </div>
          );
        }}
      />

      {/* Create Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create User">
        <div className="space-y-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Email</label>
            <input placeholder="agent@example.com" type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Password</label>
            <input placeholder="Min 8 characters" type="password" value={form.password} onChange={e => setForm({...form, password: e.target.value})}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Role</label>
            <select value={form.role} onChange={e => setForm({...form, role: e.target.value})}
              className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none">
              {roles.map(r => <option key={r.name} value={r.name}>{r.display_name || r.name}</option>)}
            </select>
          </div>
          <div className="flex gap-2 pt-2">
            <button onClick={createUser} disabled={saving || !form.email || !form.password}
              className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-medium transition-colors">
              {saving ? 'Creating...' : 'Create User'}
            </button>
            <button onClick={() => setShowCreate(false)}
              className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-sm transition-colors">Cancel</button>
          </div>
        </div>
      </Modal>

      {/* Scopes SlideOver (from card "Edit scopes") */}
      <SlideOver open={!!scopesTarget} onClose={() => setScopesTarget(null)} title={`Scopes: ${scopesTarget?.email || ''}`} subtitle={scopesTarget?.imperal_id}>
        {scopesTarget && (
          <div className="space-y-4">
            <DynamicScopeBuilder selected={scopesEditScopes} onChange={setScopesEditScopes} />
            <button onClick={saveScopesTarget} disabled={scopesSaving}
              className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-medium transition-colors">
              {scopesSaving ? 'Saving...' : 'Save Scopes'}
            </button>
          </div>
        )}
      </SlideOver>

      {/* User Detail SlideOver (full profile) */}
      <SlideOver open={!!selected} onClose={() => setSelected(null)} title={selected?.email || ''} subtitle={selected?.imperal_id} width="max-w-xl">
        {selected && (
          <div className="space-y-6">
            {/* Identity */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-zinc-500 block mb-1">Imperal ID</label>
                <p className="text-sm text-zinc-300 font-mono">{selected.imperal_id}</p>
              </div>
              <div>
                <label className="text-xs text-zinc-500 block mb-1">Tenant</label>
                <p className="text-sm text-zinc-300">{selected.tenant_id}</p>
              </div>
              <div>
                <label className="text-xs text-zinc-500 block mb-1">Auth Method</label>
                <p className="text-sm text-zinc-300">{selected.auth_method || 'password'}</p>
              </div>
              <div>
                <label className="text-xs text-zinc-500 block mb-1">Last Login</label>
                <p className="text-sm text-zinc-300">{selected.last_login ? new Date(selected.last_login).toLocaleString() : 'Never'}</p>
              </div>
            </div>

            {/* Role */}
            <div>
              <label className="text-xs text-zinc-500 block mb-1">Role</label>
              <select value={editRole} onChange={e => setEditRole(e.target.value)}
                className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none">
                {roles.map(r => <option key={r.name} value={r.name}>{r.display_name || r.name}</option>)}
              </select>
            </div>

            {/* Active toggle */}
            <div className="flex items-center gap-3">
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" checked={editActive} onChange={e => setEditActive(e.target.checked)} className="sr-only peer" />
                <div className="w-9 h-5 bg-zinc-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
              <span className="text-sm text-zinc-300">Account active</span>
            </div>

            {/* Scopes */}
            <div>
              <label className="text-xs text-zinc-500 block mb-2">Permissions (Scopes)</label>
              <DynamicScopeBuilder selected={editScopes} onChange={setEditScopes} />
            </div>

            {effectiveScopes.length > 0 && (
              <div>
                <label className="text-xs text-zinc-500 block mb-2">Effective Scopes (role + user)</label>
                <div className="flex flex-wrap gap-1">
                  {effectiveScopes.map(s => (
                    <span key={s} className="px-2 py-0.5 bg-zinc-800 border border-zinc-700/50 rounded-full text-xs text-zinc-400 font-mono">{s}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Individual Limits (override role defaults) */}
            <div className="space-y-3 pt-2 border-t border-zinc-800">
              <h3 className="text-xs text-zinc-500 uppercase tracking-wider">Individual Limits</h3>
              <p className="text-[10px] text-zinc-600">Leave empty to inherit from role. Set a value to override.</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Monthly actions</label>
                  <input
 type="number"
 min={0}
 max={100000}
 placeholder={(() => { const r = roles.find(r => r.name === editRole); return r?.monthly_action_limit != null ? `Role: ${r.monthly_action_limit}` : 'Role: 500'; })()}
 value={editUserActionLimit}
 onChange={e => setEditUserActionLimit(e.target.value)}
 className="field-chrome w-full px-3 py-1.5 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
 />
                </div>
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Concurrent tasks</label>
                  <input
 type="number"
 min={1}
 max={20}
 placeholder={(() => { const r = roles.find(r => r.name === editRole); return r?.max_concurrent_tasks != null ? `Role: ${r.max_concurrent_tasks}` : 'Role: 3'; })()}
 value={editUserTaskLimit}
 onChange={e => setEditUserTaskLimit(e.target.value)}
 className="field-chrome w-full px-3 py-1.5 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
 />
                </div>
              </div>
              {/* Context window override */}
              <div>
                <label className="text-xs text-zinc-400 block mb-1">History window</label>
                <div className="flex items-center gap-3">
                  <input
 type="number"
 min={5}
 max={200}
 value={editUserContextWindow}
 onChange={e => setEditUserContextWindow(e.target.value)}
 placeholder={(() => { const r = roles.find(r => r.name === editRole); return r?.context_window != null ? `Role: ${r.context_window}` : 'Role: 20'; })()}
 className="field-chrome w-28 px-3 py-1.5 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
 />
                  <span className="text-xs text-zinc-500">Override role default</span>
                </div>
              </div>
            </div>

            {/* Attributes */}
            <div>
              <label className="text-xs text-zinc-500 block mb-2">Attributes (ABAC)</label>
              <div className="space-y-2">
                {Object.entries(editAttrs).map(([k, v]) => (
                  <div key={k} className="flex items-center gap-2">
                    <span className="text-xs text-zinc-400 bg-zinc-800 px-2 py-1 rounded font-mono min-w-[80px]">{k}</span>
                    <input value={v} onChange={e => setEditAttrs({ ...editAttrs, [k]: e.target.value })}
 className="field-chrome flex-1 px-2 py-1 border rounded text-sm text-body focus:border-blue-500 focus:outline-none" />
                    <button onClick={() => removeAttribute(k)} className="text-zinc-600 hover:text-red-400 text-xs">remove</button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input placeholder="key" value={newAttrKey} onChange={e => setNewAttrKey(e.target.value)}
 className="field-chrome px-2 py-1 border rounded text-sm text-body w-24 focus:border-blue-500 focus:outline-none" />
                  <input placeholder="value" value={newAttrVal} onChange={e => setNewAttrVal(e.target.value)}
 className="field-chrome flex-1 px-2 py-1 border rounded text-sm text-body focus:border-blue-500 focus:outline-none" />
                  <button onClick={addAttribute} className="px-2 py-1 bg-zinc-800 hover:bg-zinc-700 rounded text-sm text-zinc-300">+ Add</button>
                </div>
              </div>
            </div>

            {/* Extensions */}
            <div>
              <label className="text-xs text-zinc-500 block mb-2">Extensions</label>
              {loadingExts ? (
                <LoadingSkeleton lines={3} />
              ) : (
                <div className="space-y-1">
                  {allExtensions.map(ext => {
                    const userExt = userExtMap.get(ext.app_id);
                    const hasAccess = userExt?.has_access !== false && userExt?.enabled !== false;
                    const isEnabled = userExt?.enabled !== false;
                    const isRoleDefault = userExt?.source === 'role_default';
                    const isToggling = togglingExt === ext.app_id;

                    return (
                      <div
                        key={ext.app_id}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors ${
                          hasAccess && isEnabled ? 'bg-zinc-800/70' : 'bg-zinc-900/50 hover:bg-zinc-800/30'
                        }`}
                      >
                        <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                          <input
                            type="checkbox"
                            checked={hasAccess && isEnabled}
                            disabled={isToggling || isRoleDefault}
                            onChange={() => toggleExtension(ext, isEnabled, isRoleDefault)}
                            className="sr-only peer"
                          />
                          <div className={`w-8 h-4 rounded-full peer after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all ${
                            isRoleDefault ? 'bg-zinc-600 cursor-not-allowed' : 'bg-zinc-700 peer-checked:bg-blue-600 peer-checked:after:translate-x-4'
                          } ${isToggling ? 'opacity-50' : ''}`} />
                        </label>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-zinc-300">{ext.display_name || ext.app_id}</p>
                        </div>
                        {isRoleDefault && (
                          <span className="px-1.5 py-0.5 bg-zinc-700/50 border border-zinc-600/50 rounded text-[10px] text-zinc-500 flex-shrink-0">role default</span>
                        )}
                        {hasAccess && isEnabled && !isRoleDefault && (
                          <span className="px-1.5 py-0.5 bg-blue-900/30 border border-blue-800/50 rounded text-[10px] text-blue-400 flex-shrink-0">manual</span>
                        )}
                        {!isEnabled && (
                          <span className="px-1.5 py-0.5 bg-red-900/30 border border-red-800/50 rounded text-[10px] text-red-400 flex-shrink-0">disabled</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-4 border-t border-zinc-800">
              <button onClick={saveUser} disabled={saving}
                className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-medium transition-colors">
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
              {selected.is_active && (
                <button onClick={() => deactivateUser()}
                  className="px-4 py-2 bg-zinc-800 hover:bg-red-900/50 border border-zinc-700 hover:border-red-800 rounded-lg text-sm text-zinc-400 hover:text-red-300 transition-colors">
                  Deactivate
                </button>
              )}
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
