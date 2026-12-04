'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useEvent } from '@/lib/use-events';
import Badge from '@/components/ui/Badge';
import CardList from '@/components/ui/CardList';
import SlideOver from '@/components/ui/SlideOver';
import LoadingSkeleton from '@/components/ui/LoadingSkeleton';
import { useToast } from '@/components/ui/Toast';
import SettingsModal from '@/app/(app)/admin/extensions/SettingsModal';

interface ExtensionApp {
  app_id: string;
  display_name: string;
  description?: string;
  status: string;
  version?: string;
  category?: string;
  required_scopes?: string[];
  icon?: string;
  tools?: Array<{ id: string; name: string; description?: string }>;
}

interface ExtUser {
  user_id: string;
  imperal_id?: string;
  email: string;
  display_name?: string;
  role: string;
  source: 'role_default' | 'manual';
  enabled?: boolean;
}

interface AccessPolicy {
  mode?: string;
  required_scopes?: string[];
  denied_roles?: string[];
  denied_users?: string[];
}

interface Props {
  refreshKey?: number;
  focusTarget?: string | null;
  onRefresh: () => void;
}

export default function ExtensionsTab({ focusTarget, onRefresh, refreshKey }: Props) {
  const { toast } = useToast();
  const [extensions, setExtensions] = useState<ExtensionApp[]>([]);
  const [loading, setLoading] = useState(true);
  const [sseRefresh, setSseRefresh] = useState(0);

  // SSE: live refresh on extension changes
  useEvent('extension', useCallback(() => {
    setSseRefresh(n => n + 1);
  }, []));


  // SlideOver state (full detail)
  const [selected, setSelected] = useState<ExtensionApp | null>(null);
  const [extUsers, setExtUsers] = useState<ExtUser[]>([]);
  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);

  // Settings modal state
  const [settingsApp, setSettingsApp] = useState<{ appId: string; name: string } | null>(null);

  // Access policy SlideOver
  const [policyTarget, setPolicyTarget] = useState<ExtensionApp | null>(null);
  const [policyData, setPolicyData] = useState<AccessPolicy>({});
  const [policySaving, setPolicySaving] = useState(false);
  const [allRoles, setAllRoles] = useState<any[]>([]);
  const [allScopes, setAllScopes] = useState<string[]>([]);

  // User counts per extension
  const [userCounts, setUserCounts] = useState<Record<string, number>>({});

  // Card-level users cache
  const [cardUsers, setCardUsers] = useState<Record<string, ExtUser[]>>({});

  useEffect(() => {
    Promise.all([
      fetch('/api/admin/extensions').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/admin/roles').then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/admin/scopes').then(r => r.ok ? r.json() : null).catch(() => null),
    ]).then(([d, roles, scopes]) => {
      const apps = Array.isArray(d) ? d : d?.apps || [];
      setExtensions(apps);
      setAllRoles(Array.isArray(roles) ? roles : []);
      const scopeList = Array.isArray(scopes) ? scopes.map((s: any) => s.scope) : [];
      setAllScopes(scopeList);
      setLoading(false);
      // Fetch user counts
      apps.forEach((app: ExtensionApp) => {
        fetch(`/api/admin/extensions/${app.app_id}/users`).then(r => r.ok ? r.json() : null)
          .then(users => {
            const list = Array.isArray(users) ? users : users?.users || [];
            setUserCounts(prev => ({ ...prev, [app.app_id]: list.length }));
            setCardUsers(prev => ({ ...prev, [app.app_id]: list }));
          })
          .catch(() => {});
      });
    });
  }, [refreshKey, sseRefresh]);

  const selectExtension = useCallback(async (ext: ExtensionApp) => {
    setSelected(ext);
    setLoadingUsers(true);
    setExtUsers([]);
    try {
      const [usersRes, allRes] = await Promise.all([
        fetch(`/api/admin/extensions/${ext.app_id}/users`).then(r => r.ok ? r.json() : null),
        fetch('/api/admin/users').then(r => r.ok ? r.json() : null),
      ]);
      const uList = Array.isArray(usersRes) ? usersRes : usersRes?.users || [];
      setExtUsers(uList);
      setAllUsers(Array.isArray(allRes) ? allRes : []);
    } catch { /* ignore */ }
    setLoadingUsers(false);
  }, []);

  const toggleUserAccess = async (user: any, currentlyEnabled: boolean) => {
    if (!selected) return;
    setToggling(user.imperal_id);
    try {
      if (currentlyEnabled) {
        // Currently enabled, disable extension for user
        const res = await fetch(`/api/admin/users/${user.imperal_id}/extensions/disable`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ app_id: selected.app_id }),
        });
        if (res.ok) {
          toast(`Disabled ${selected.display_name} for ${user.email}`);
          setExtUsers(prev => prev.map(u => (u.user_id || u.imperal_id) === user.imperal_id ? { ...u, enabled: false } : u));
        } else {
          const err = await res.json().catch(() => ({}));
          toast(err.detail || 'Failed to disable', 'error');
        }
      } else {
        // Currently disabled, re-enable extension for user
        const res = await fetch(`/api/admin/users/${user.imperal_id}/extensions/disable?app_id=${selected.app_id}`, { method: 'DELETE' });
        if (res.ok) {
          toast(`Enabled ${selected.display_name} for ${user.email}`);
          setExtUsers(prev => prev.map(u => (u.user_id || u.imperal_id) === user.imperal_id ? { ...u, enabled: true } : u));
        } else {
          const err = await res.json().catch(() => ({}));
          toast(err.detail || 'Failed to enable', 'error');
        }
      }
      onRefresh();
    } catch { toast('Network error', 'error'); }
    setToggling(null);
  };

  const openPolicyEditor = useCallback(async (ext: ExtensionApp) => {
    setPolicyTarget(ext);
    setPolicyData({});
    setPolicySaving(false);
    try {
      const res = await fetch(`/api/admin/extensions/${ext.app_id}/access-policy`);
      if (res.ok) {
        const data = await res.json();
        setPolicyData(data || {});
      }
    } catch { /* start with empty */ }
  }, []);

  const savePolicy = async () => {
    if (!policyTarget) return;
    setPolicySaving(true);
    try {
      const res = await fetch(`/api/admin/extensions/${policyTarget.app_id}/access-policy`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(policyData),
      });
      if (res.ok) {
        toast('Access policy saved');
        setPolicyTarget(null);
        onRefresh();
      } else {
        const err = await res.json().catch(() => ({}));
        toast(err.detail || 'Failed to save policy', 'error');
      }
    } catch { toast('Network error', 'error'); }
    setPolicySaving(false);
  };

  const extUserIds = useMemo(() => new Set(extUsers.map(u => u.user_id || u.imperal_id)), [extUsers]);

  const modeColor = (mode?: string) => {
    if (mode === 'public') return 'bg-green-900/50 text-green-300 border-green-800';
    if (mode === 'restricted') return 'bg-amber-900/50 text-amber-300 border-amber-800';
    return 'bg-zinc-800 text-zinc-400 border-zinc-700';
  };

  if (loading) return <LoadingSkeleton lines={5} />;

  return (
    <div className="h-full flex flex-col">
      <CardList
        items={extensions}
        getId={(ext) => ext.app_id}
        searchFn={(ext, q) => {
          const lq = q.toLowerCase();
          return (ext.app_id.toLowerCase().includes(lq) || ext.display_name?.toLowerCase().includes(lq)) ?? false;
        }}
        filterOptions={[
          {
            key: 'category',
            label: 'All Categories',
            values: [...new Set(extensions.map(e => e.category).filter(Boolean))].sort().map(c => ({
              value: c!, label: c!.charAt(0).toUpperCase() + c!.slice(1)
            })),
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
        filterFn={(ext, filters) => {
          if (filters.category && ext.category !== filters.category) return false;
          if (filters.status === 'active' && ext.status !== 'active') return false;
          if (filters.status === 'inactive' && ext.status === 'active') return false;
          return true;
        }}
        focusId={focusTarget}
        emptyMessage="No extensions match filters"
        renderCollapsed={(ext) => (
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-md bg-zinc-700/50 flex items-center justify-center text-xs font-bold text-zinc-300 flex-shrink-0 uppercase">{(ext.display_name || ext.app_id).charAt(0)}</span>
            <span className="text-sm text-zinc-200 font-medium truncate">{ext.display_name || ext.app_id}</span>
            <Badge label={ext.status} variant={ext.status === 'active' ? 'active' : 'inactive'} size="sm" />
            {ext.category && <span className="text-[10px] text-zinc-600 flex-shrink-0 capitalize">{ext.category}</span>}
            <span className="text-[10px] text-zinc-500 flex-shrink-0">{userCounts[ext.app_id] ?? '-'} users</span>
          </div>
        )}
        renderExpanded={(ext) => {
          const users = cardUsers[ext.app_id] || [];

          return (
            <div className="space-y-3 pt-2">
              {/* Info */}
              {ext.description && (
                <p className="text-xs text-zinc-400">{ext.description}</p>
              )}

              {/* Category & version */}
              {(ext.category || ext.version) && (
                <div className="flex items-center gap-2 text-xs text-zinc-500">
                  {ext.category && <span className="capitalize">{ext.category}</span>}
                  {ext.category && ext.version && <span className="text-subtle">|</span>}
                  {ext.version && <span className="font-mono">{ext.version}</span>}
                </div>
              )}

              {/* Access Policy summary */}
              <div>
                <span className="text-xs text-zinc-500 block mb-1.5">Access Policy:</span>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-zinc-500">Mode:</span>
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-medium ${modeColor(ext.status === 'active' ? 'public' : 'restricted')}`}>
                      {ext.status === 'active' ? 'public' : 'restricted'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-zinc-500">Required scopes:</span>
                    {(ext.required_scopes || []).length > 0 ? (
                      (ext.required_scopes || []).map(s => (
                        <Badge key={s} label={s} variant="scope" size="sm" />
                      ))
                    ) : (
                      <span className="text-zinc-600">none</span>
                    )}
                  </div>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); openPolicyEditor(ext); }}
                  className="text-[10px] text-blue-400 hover:text-blue-300 mt-1.5"
                >
                  Edit access policy &rarr;
                </button>
              </div>

              {/* Users */}
              <div>
                <span className="text-xs text-zinc-500 block mb-1">Users ({userCounts[ext.app_id] ?? 0}):</span>
                <div className="flex items-center gap-1 flex-wrap">
                  {users.slice(0, 4).map(u => (
                    <span key={u.user_id || u.imperal_id} className="px-1.5 py-0.5 bg-zinc-800 border border-zinc-700/50 rounded text-[10px] text-zinc-300">{u.email}</span>
                  ))}
                  {users.length > 4 && (
                    <span className="text-[10px] text-zinc-500">+{users.length - 4} more</span>
                  )}
                  {users.length === 0 && <span className="text-[10px] text-zinc-600">No users</span>}
                </div>
              </div>

              {/* Tools */}
              {ext.tools && ext.tools.length > 0 && (
                <div>
                  <span className="text-xs text-zinc-500 block mb-1">Tools ({ext.tools.length}):</span>
                  <div className="flex flex-wrap gap-1">
                    {ext.tools.slice(0, 5).map(t => (
                      <span key={t.id || t.name} className="px-1.5 py-0.5 bg-zinc-800 border border-zinc-700/50 rounded text-[10px] text-zinc-400 font-mono">{t.name}</span>
                    ))}
                    {ext.tools.length > 5 && <span className="text-[10px] text-zinc-600">+{ext.tools.length - 5}</span>}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  onClick={(e) => { e.stopPropagation(); setSettingsApp({ appId: ext.app_id, name: ext.display_name || ext.app_id }); }}
                  className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                >
                  Extension settings &rarr;
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); selectExtension(ext); }}
                  className="text-xs text-zinc-400 hover:text-zinc-300 transition-colors"
                >
                  Manage users &rarr;
                </button>
              </div>
            </div>
          );
        }}
      />

      {/* Access Policy SlideOver */}
      <SlideOver open={!!policyTarget} onClose={() => setPolicyTarget(null)} title={`Access Policy: ${policyTarget?.display_name || ''}`} subtitle={policyTarget?.app_id}>
        {policyTarget && (
          <div className="space-y-5">
            {/* Mode */}
            <div>
              <label className="text-xs text-zinc-500 block mb-1">Mode</label>
              <select
                value={policyData.mode || 'public'}
                onChange={e => setPolicyData(prev => ({ ...prev, mode: e.target.value }))}
                className="w-full px-3 py-2 bg-zinc-800 border border-zinc-700 rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
              >
                <option value="public">Public</option>
                <option value="restricted">Restricted</option>
              </select>
            </div>

            {/* Required scopes */}
            <div>
              <label className="text-xs text-zinc-500 block mb-1">Required Scopes</label>
              <div className="space-y-1 max-h-[200px] overflow-y-auto bg-zinc-800/50 rounded-lg border border-zinc-700 p-2">
                {allScopes.map(scope => {
                  const checked = (policyData.required_scopes || []).includes(scope);
                  return (
                    <label key={scope} className="flex items-center gap-2 px-1 py-0.5 hover:bg-zinc-700/30 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const current = policyData.required_scopes || [];
                          setPolicyData(prev => ({
                            ...prev,
                            required_scopes: checked ? current.filter(s => s !== scope) : [...current, scope],
                          }));
                        }}
                        className="rounded border-zinc-600 bg-zinc-700 text-blue-500"
                      />
                      <span className="text-xs text-zinc-300 font-mono">{scope}</span>
                    </label>
                  );
                })}
                {allScopes.length === 0 && <p className="text-xs text-zinc-600 py-2 text-center">No scopes available</p>}
              </div>
            </div>

            {/* Denied roles */}
            <div>
              <label className="text-xs text-zinc-500 block mb-1">Denied Roles</label>
              <div className="space-y-1 bg-zinc-800/50 rounded-lg border border-zinc-700 p-2">
                {allRoles.map(role => {
                  const checked = (policyData.denied_roles || []).includes(role.name);
                  return (
                    <label key={role.name} className="flex items-center gap-2 px-1 py-0.5 hover:bg-zinc-700/30 rounded cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const current = policyData.denied_roles || [];
                          setPolicyData(prev => ({
                            ...prev,
                            denied_roles: checked ? current.filter(r => r !== role.name) : [...current, role.name],
                          }));
                        }}
                        className="rounded border-zinc-600 bg-zinc-700 text-blue-500"
                      />
                      <span className="text-xs text-zinc-300">{role.display_name || role.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Denied users */}
            <div>
              <label className="text-xs text-zinc-500 block mb-1">Denied Users (comma-separated imperal_ids)</label>
              <input
 value={(policyData.denied_users || []).join(', ')}
 onChange={e => setPolicyData(prev => ({
 ...prev,
 denied_users: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
 }))}
 placeholder="user_id_1, user_id_2"
 className="field-chrome w-full px-3 py-2 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
 />
            </div>

            <button onClick={savePolicy} disabled={policySaving}
              className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-medium transition-colors">
              {policySaving ? 'Saving...' : 'Save Access Policy'}
            </button>
          </div>
        )}
      </SlideOver>

      {/* Settings Modal */}
      {settingsApp && (
        <SettingsModal
          appId={settingsApp.appId}
          appName={settingsApp.name}
          onClose={() => setSettingsApp(null)}
        />
      )}

      {/* Extension Detail SlideOver (settings) */}
      <SlideOver
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.display_name || selected?.app_id || ''}
        subtitle={selected?.app_id}
        width="max-w-xl"
      >
        {selected && (
          <div className="space-y-6">
            {/* Extension info */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-zinc-500 block mb-1">App ID</label>
                <p className="text-sm text-zinc-300 font-mono">{selected.app_id}</p>
              </div>
              <div>
                <label className="text-xs text-zinc-500 block mb-1">Status</label>
                <Badge label={selected.status} variant={selected.status === 'active' ? 'active' : 'inactive'} />
              </div>
              {selected.version && (
                <div>
                  <label className="text-xs text-zinc-500 block mb-1">Version</label>
                  <p className="text-sm text-zinc-300">{selected.version}</p>
                </div>
              )}
              {selected.category && (
                <div>
                  <label className="text-xs text-zinc-500 block mb-1">Category</label>
                  <p className="text-sm text-zinc-300 capitalize">{selected.category}</p>
                </div>
              )}
              {selected.description && (
                <div className="col-span-2">
                  <label className="text-xs text-zinc-500 block mb-1">Description</label>
                  <p className="text-sm text-zinc-300">{selected.description}</p>
                </div>
              )}
            </div>

            {/* Required scopes */}
            {selected.required_scopes && selected.required_scopes.length > 0 && (
              <div>
                <label className="text-xs text-zinc-500 block mb-2">Required Scopes</label>
                <div className="flex flex-wrap gap-1">
                  {selected.required_scopes.map(s => (
                    <span key={s} className="px-2 py-0.5 bg-zinc-800 border border-zinc-700/50 rounded-full text-xs text-zinc-400 font-mono">{s}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Tools */}
            {selected.tools && selected.tools.length > 0 && (
              <div>
                <label className="text-xs text-zinc-500 block mb-2">Tools ({selected.tools.length})</label>
                <div className="space-y-1">
                  {selected.tools.map(t => (
                    <div key={t.id || t.name} className="flex items-start gap-2 px-2 py-1.5 bg-zinc-800/50 rounded-lg">
                      <span className="text-xs text-zinc-300 font-mono">{t.name}</span>
                      {t.description && <span className="text-xs text-zinc-600 truncate">{t.description}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* User access management */}
            <div>
              <label className="text-xs text-zinc-500 block mb-2">User Access ({extUsers.length} users)</label>
              {loadingUsers ? (
                <LoadingSkeleton lines={3} />
              ) : (
                <div className="space-y-1 max-h-[300px] overflow-y-auto">
                  {allUsers.map(user => {
                    const extUser = extUsers.find(u => (u.user_id || u.imperal_id) === user.imperal_id);
                    const hasAccess = !!extUser;
                    const isEnabled = extUser?.enabled !== false;
                    const isRoleDefault = extUser?.source === 'role_default';
                    const isToggling = toggling === user.imperal_id;

                    return (
                      <div
                        key={user.imperal_id}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-lg transition-colors ${
                          hasAccess && isEnabled ? 'bg-zinc-800/70' : 'bg-zinc-900/50 hover:bg-zinc-800/30'
                        }`}
                      >
                        <label className="relative inline-flex items-center cursor-pointer flex-shrink-0">
                          <input
                            type="checkbox"
                            checked={hasAccess && isEnabled}
                            disabled={isToggling || isRoleDefault}
                            onChange={() => toggleUserAccess(user, isEnabled)}
                            className="sr-only peer"
                          />
                          <div className={`w-8 h-4 rounded-full peer after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-3 after:w-3 after:transition-all ${
                            isRoleDefault ? 'bg-zinc-600 cursor-not-allowed' : 'bg-zinc-700 peer-checked:bg-blue-600 peer-checked:after:translate-x-4'
                          } ${isToggling ? 'opacity-50' : ''}`} />
                        </label>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-zinc-300 truncate">{user.email}</p>
                          {user.display_name && <p className="text-[10px] text-zinc-600 truncate">{user.display_name}</p>}
                        </div>
                        <Badge label={user.role} size="sm" />
                        {isRoleDefault && (
                          <span className="px-1.5 py-0.5 bg-zinc-700/50 border border-zinc-600/50 rounded text-[10px] text-zinc-500 flex-shrink-0">role default</span>
                        )}
                        {hasAccess && isEnabled && !isRoleDefault && (
                          <span className="px-1.5 py-0.5 bg-blue-900/30 border border-blue-800/50 rounded text-[10px] text-blue-400 flex-shrink-0">manual</span>
                        )}
                        {hasAccess && !isEnabled && (
                          <span className="px-1.5 py-0.5 bg-red-900/30 border border-red-800/50 rounded text-[10px] text-red-400 flex-shrink-0">disabled</span>
                        )}
                      </div>
                    );
                  })}
                  {allUsers.length === 0 && (
                    <p className="text-xs text-zinc-600 py-4 text-center">No users found</p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
