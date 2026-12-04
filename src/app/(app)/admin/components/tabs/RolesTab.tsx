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

export default function RolesTab({ focusTarget, onRefresh, refreshKey }: Props) {
  const { toast } = useToast();
  const [roles, setRoles] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [sseRefresh, setSseRefresh] = useState(0);

  // SSE: live refresh on role changes
  useEvent('role', useCallback(() => {
    setSseRefresh(n => n + 1);
  }, []));

  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [form, setForm] = useState({ name: '', display_name: '', default_scopes: [] as string[] });
  const [editScopes, setEditScopes] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [cascadeOnSave, setCascadeOnSave] = useState(false);

  // Limits & Policies editing
  const [editActionLimit, setEditActionLimit] = useState(500);
  const [editTaskLimit, setEditTaskLimit] = useState(3);
  const [editConfPolicy, setEditConfPolicy] = useState('default_on');
  const [editContextWindow, setEditContextWindow] = useState(20);

  // Scopes SlideOver from card expanded
  const [scopesTarget, setScopesTarget] = useState<any>(null);
  const [scopesEditScopes, setScopesEditScopes] = useState<string[]>([]);
  const [scopesSaving, setScopesSaving] = useState(false);
  const [scopesCascade, setScopesCascade] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/admin/roles').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/admin/users').then(r => r.ok ? r.json() : null).catch(() => null),
    ]).then(([r, u]) => {
      if (r) setRoles(Array.isArray(r) ? r : []);
      if (u) setUsers(Array.isArray(u) ? u : []);
      setLoading(false);
    });
  }, [refreshKey, sseRefresh]);

  const selectRole = (r: any) => {
    setSelected(r);
    setEditScopes([...(r.default_scopes || [])]);
    setCascadeOnSave(false);
    setEditActionLimit(r.monthly_action_limit ?? 500);
    setEditTaskLimit(r.max_concurrent_tasks ?? 3);
    setEditConfPolicy(r.confirmation_policy || 'default_on');
    setEditContextWindow(r.context_window ?? 20);
  };

  const createRole = async () => {
    if (!form.name) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/roles', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        toast('Role created');
        setShowCreate(false);
        setForm({ name: '', display_name: '', default_scopes: [] });
        onRefresh();
      } else {
        const err = await res.json().catch(() => ({}));
        toast(err.detail || 'Failed to create role', 'error');
      }
    } catch { toast('Network error', 'error'); }
    setSaving(false);
  };

  const saveRole = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      const body: any = selected.is_system
        ? { monthly_action_limit: editActionLimit, max_concurrent_tasks: editTaskLimit, confirmation_policy: editConfPolicy, context_window: editContextWindow }
        : { default_scopes: editScopes, monthly_action_limit: editActionLimit, max_concurrent_tasks: editTaskLimit, confirmation_policy: editConfPolicy, context_window: editContextWindow };
      if (!selected.is_system && cascadeOnSave) body.cascade = true;
      const res = await fetch(`/api/admin/roles/${selected.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) { toast('Role updated'); setSelected(null); onRefresh(); }
      else { const err = await res.json().catch(() => ({})); toast(err.detail || err.error || 'Failed to save role', 'error'); }
    } catch { toast('Network error', 'error'); }
    setSaving(false);
  };

  const deleteRole = async (r: any) => {
    if (r.is_system || !confirm(`Delete "${r.display_name || r.name}"?`)) return;
    try {
      const res = await fetch(`/api/admin/roles/${r.id}`, { method: 'DELETE' });
      if (res.ok) { toast('Role deleted'); onRefresh(); }
      else { const err = await res.json().catch(() => ({})); toast(err.detail || err.error || 'Failed to delete role', 'error'); }
    } catch { toast('Network error', 'error'); }
  };

  const saveScopesTarget = async () => {
    if (!scopesTarget || scopesTarget.is_system) return;
    setScopesSaving(true);
    try {
      const body: any = { default_scopes: scopesEditScopes };
      if (scopesCascade) body.cascade = true;
      const res = await fetch(`/api/admin/roles/${scopesTarget.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) { toast('Scopes updated'); setScopesTarget(null); onRefresh(); }
      else { const err = await res.json().catch(() => ({})); toast(err.detail || err.error || 'Failed to save scopes', 'error'); }
    } catch { toast('Network error', 'error'); }
    setScopesSaving(false);
  };

  // Get users for a role
  const getUsersForRole = useCallback((roleName: string) => {
    return users.filter(u => u.role === roleName);
  }, [users]);

  if (loading) return <LoadingSkeleton lines={4} />;

  return (
    <div className="h-full flex flex-col">
      <CardList
        items={roles}
        getId={(r) => r.id || r.name}
        searchFn={(r, q) => {
          const lq = q.toLowerCase();
          return (r.name?.toLowerCase().includes(lq) || r.display_name?.toLowerCase().includes(lq)) ?? false;
        }}
        focusId={focusTarget}
        createLabel="New Role"
        onCreate={() => setShowCreate(true)}
        emptyMessage="No roles defined"
        renderCollapsed={(r) => (
          <div className="flex items-center gap-2 min-w-0">
            {r.is_system && (
              <svg className="w-3.5 h-3.5 text-yellow-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            )}
            <span className="text-sm text-zinc-200 font-medium truncate">{r.display_name || r.name}</span>
            <span className="px-1.5 py-0.5 bg-zinc-800 border border-zinc-700/50 rounded text-[10px] text-zinc-500 font-mono flex-shrink-0">{r.name}</span>
            <span className="px-1.5 py-0.5 bg-zinc-800 border border-zinc-700/50 rounded text-[10px] text-zinc-400 flex-shrink-0">{r.user_count ?? getUsersForRole(r.name).length} users</span>
            <span className="px-1.5 py-0.5 bg-zinc-800 border border-zinc-700/50 rounded text-[10px] text-zinc-400 flex-shrink-0">{(r.default_scopes || []).length} scopes</span>
          </div>
        )}
        renderExpanded={(r) => {
          const roleUsers = getUsersForRole(r.name);

          return (
            <div className="space-y-3 pt-2">
              {/* Scopes */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-xs text-zinc-500">Scopes:</span>
                  {!r.is_system && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setScopesTarget(r);
                        setScopesEditScopes([...(r.default_scopes || [])]);
                        setScopesCascade(false);
                      }}
                      className="text-[10px] text-blue-400 hover:text-blue-300"
                    >
                      Edit scopes &rarr;
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {(r.default_scopes || []).slice(0, 5).map((s: string) => (
                    <Badge key={s} label={s} variant="scope" size="sm" />
                  ))}
                  {(r.default_scopes || []).length > 5 && (
                    <span className="text-[10px] text-zinc-600">+{(r.default_scopes || []).length - 5}</span>
                  )}
                  {(r.default_scopes || []).length === 0 && (
                    <span className="text-[10px] text-zinc-600">No scopes</span>
                  )}
                </div>
              </div>

              {/* Default extensions */}
              {r.default_extensions && r.default_extensions.length > 0 && (
                <div>
                  <span className="text-xs text-zinc-500 block mb-1">Default extensions:</span>
                  <div className="flex flex-wrap gap-1">
                    {r.default_extensions.map((ext: string) => (
                      <span key={ext} className="px-1.5 py-0.5 bg-zinc-800 border border-zinc-700/50 rounded text-[10px] text-zinc-400">{ext}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* Users with this role */}
              <div>
                <span className="text-xs text-zinc-500 block mb-1">Users with this role:</span>
                {roleUsers.length === 0 ? (
                  <span className="text-[10px] text-zinc-600">No users</span>
                ) : (
                  <div className="flex items-center gap-1 flex-wrap">
                    {roleUsers.slice(0, 3).map(u => (
                      <span key={u.imperal_id} className="px-1.5 py-0.5 bg-zinc-800 border border-zinc-700/50 rounded text-[10px] text-zinc-300">{u.email}</span>
                    ))}
                    {roleUsers.length > 3 && (
                      <span className="text-[10px] text-zinc-500">and {roleUsers.length - 3} more</span>
                    )}
                  </div>
                )}
              </div>

              {/* Limits & Policies */}
              <div>
                <span className="text-xs text-zinc-500 block mb-1.5">Limits & Policies:</span>
                <div className="flex flex-wrap gap-2">
                  <span className="px-2 py-1 bg-zinc-800 border border-zinc-700/50 rounded text-[11px] text-zinc-300">
                    Actions: {r.monthly_action_limit ?? 500}/mo
                  </span>
                  <span className="px-2 py-1 bg-zinc-800 border border-zinc-700/50 rounded text-[11px] text-zinc-300">
                    Tasks: {r.max_concurrent_tasks ?? 3} concurrent
                  </span>
                  <span className="px-2 py-1 bg-zinc-800 border border-zinc-700/50 rounded text-[11px] text-zinc-300">
                    History: {r.context_window ?? 20} msgs
                  </span>
                  <span className={`px-2 py-1 rounded text-[11px] border ${
                    r.confirmation_policy === 'enforced' ? 'bg-blue-900/30 border-blue-800/50 text-blue-300' :
                    r.confirmation_policy === 'disabled' ? 'bg-red-900/30 border-red-800/50 text-red-300' :
                    'bg-zinc-800 border-zinc-700/50 text-zinc-300'
                  }`}>
                    Confirmation: {r.confirmation_policy || 'default_on'}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={(e) => { e.stopPropagation(); selectRole(r); }}
                  className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                >
                  Full details &rarr;
                </button>
                {!r.is_system && (
                  <button
                    onClick={(e) => { e.stopPropagation(); deleteRole(r); }}
                    className="text-xs text-red-500/70 hover:text-red-400 transition-colors ml-auto"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          );
        }}
      />

      {/* Create Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Role" maxWidth="max-w-lg">
        <div className="space-y-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Role Name</label>
            <input placeholder="e.g. agent" value={form.name} onChange={e => setForm({...form, name: e.target.value})}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Display Name</label>
            <input placeholder="e.g. Field Agent" value={form.display_name} onChange={e => setForm({...form, display_name: e.target.value})}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-2">Default Scopes</label>
            <DynamicScopeBuilder selected={form.default_scopes} onChange={s => setForm({...form, default_scopes: s})} />
          </div>
          <div className="flex gap-2 pt-2">
            <button onClick={createRole} disabled={saving || !form.name}
              className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-medium transition-colors">
              {saving ? 'Creating...' : 'Create Role'}
            </button>
            <button onClick={() => setShowCreate(false)}
              className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-sm transition-colors">Cancel</button>
          </div>
        </div>
      </Modal>

      {/* Scopes SlideOver (from card "Edit scopes") */}
      <SlideOver open={!!scopesTarget} onClose={() => setScopesTarget(null)} title={`Scopes: ${scopesTarget?.display_name || scopesTarget?.name || ''}`} subtitle={scopesTarget?.is_system ? 'System Role (read-only)' : 'Custom Role'}>
        {scopesTarget && (
          <div className="space-y-4">
            <DynamicScopeBuilder selected={scopesEditScopes} onChange={setScopesEditScopes} readonly={scopesTarget.is_system} />
            {!scopesTarget.is_system && (
              <>
                <div className="flex items-center gap-3">
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" checked={scopesCascade} onChange={e => setScopesCascade(e.target.checked)} className="sr-only peer" />
                    <div className="w-9 h-5 bg-zinc-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                  </label>
                  <span className="text-sm text-zinc-300">Cascade to existing users</span>
                </div>
                <button onClick={saveScopesTarget} disabled={scopesSaving}
                  className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-medium transition-colors">
                  {scopesSaving ? 'Saving...' : 'Save Scopes'}
                </button>
              </>
            )}
          </div>
        )}
      </SlideOver>

      {/* Role Detail SlideOver (full details) */}
      <SlideOver open={!!selected} onClose={() => setSelected(null)} title={selected?.display_name || selected?.name || ''} subtitle={selected?.is_system ? 'System Role' : 'Custom Role'}>
        {selected && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-zinc-500 block mb-1">Name</label>
                <p className="text-sm text-zinc-300 font-mono">{selected.name}</p>
              </div>
              <div>
                <label className="text-xs text-zinc-500 block mb-1">Type</label>
                <Badge label={selected.is_system ? 'system' : 'custom'} variant={selected.is_system ? 'system' : 'default'} />
              </div>
            </div>

            <div>
              <label className="text-xs text-zinc-500 block mb-2">Default Scopes</label>
              <DynamicScopeBuilder selected={editScopes} onChange={setEditScopes} readonly={selected.is_system} />
            </div>

            {/* Limits & Policies */}
            <div className="space-y-4 pt-2 border-t border-zinc-800">
              <h3 className="text-xs text-zinc-500 uppercase tracking-wider">Limits & Policies</h3>
              
              {/* Monthly action limit */}
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Monthly action limit</label>
                <div className="flex items-center gap-3">
                  <input
 type="number"
 min={0}
 max={100000}
 value={editActionLimit}
 onChange={e => setEditActionLimit(Number(e.target.value))}
 className="field-chrome w-28 px-3 py-1.5 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none disabled:opacity-50"
 />
                  <span className="text-xs text-zinc-500">0 = unlimited</span>
                </div>
              </div>

              {/* Context window */}
              <div>
                <label className="text-xs text-zinc-400 block mb-1">History window (messages)</label>
                <div className="flex items-center gap-3">
                  <input
 type="number"
 min={5}
 max={200}
 value={editContextWindow}
 onChange={e => setEditContextWindow(Number(e.target.value))}
 className="field-chrome w-28 px-3 py-1.5 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
 />
                  <span className="text-xs text-zinc-500">How many messages LLM sees</span>
                </div>
              </div>

              {/* Concurrent task limit */}
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Max concurrent tasks</label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 5, 10, 20].map(n => (
                    <button
                      key={n}
                      onClick={() => setEditTaskLimit(n)}
                      className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${
                        editTaskLimit === n
                          ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                          : 'border-zinc-700 text-zinc-400 hover:border-zinc-600 hover:text-zinc-300'
                      } disabled:opacity-50`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Confirmation policy */}
              <div>
                <label className="text-xs text-zinc-400 block mb-1">Confirmation policy</label>
                <div className="flex items-center gap-2">
                  {[
                    { value: 'enforced', label: 'Enforced', desc: 'Users cannot disable' },
                    { value: 'default_on', label: 'Default On', desc: 'On by default, users can disable' },
                    { value: 'default_off', label: 'Default Off', desc: 'Off by default, users can enable' },
                    { value: 'disabled', label: 'Disabled', desc: 'Users cannot enable' },
                  ].map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => setEditConfPolicy(opt.value)}
                      title={opt.desc}
                      className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${
                        editConfPolicy === opt.value
                          ? opt.value === 'enforced' ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                            : opt.value === 'disabled' ? 'bg-red-600/20 border-red-500/50 text-red-300'
                            : 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                          : 'border-zinc-700 text-zinc-400 hover:border-zinc-600 hover:text-zinc-300'
                      } disabled:opacity-50`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {!selected.is_system && (
              <div className="flex items-center gap-3">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked={cascadeOnSave} onChange={e => setCascadeOnSave(e.target.checked)} className="sr-only peer" />
                  <div className="w-9 h-5 bg-zinc-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
                <span className="text-sm text-zinc-300">Cascade to existing users</span>
              </div>
            )}
            <button onClick={saveRole} disabled={saving}
              className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-medium transition-colors">
              {saving ? 'Saving...' : 'Save Role'}
            </button>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
