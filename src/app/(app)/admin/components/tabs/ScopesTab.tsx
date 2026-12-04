'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useEvent } from '@/lib/use-events';
import Badge from '@/components/ui/Badge';
import CardList from '@/components/ui/CardList';
import Modal from '@/components/ui/Modal';
import LoadingSkeleton from '@/components/ui/LoadingSkeleton';
import { useToast } from '@/components/ui/Toast';

interface ScopeDef {
  id: string;
  resource: string;
  action: string;
  scope: string;
  display_name?: string;
  description?: string;
  source?: string;
  source_id?: string;
  is_system?: boolean;
}

interface Props {
  refreshKey?: number;
  focusTarget?: string | null;
  onRefresh: () => void;
}

export default function ScopesTab({ focusTarget, onRefresh, refreshKey }: Props) {
  const { toast } = useToast();
  const [scopes, setScopes] = useState<ScopeDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [sseRefresh, setSseRefresh] = useState(0);

  // SSE: live refresh on scope changes
  useEvent('scope', useCallback(() => {
    setSseRefresh(n => n + 1);
  }, []));

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ resource: '', action: '', display_name: '', description: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/admin/scopes').then(r => r.ok ? r.json() : null).catch(() => null)
      .then(d => { if (d) setScopes(Array.isArray(d) ? d : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [refreshKey, sseRefresh]);

  const resources = useMemo(() => [...new Set(scopes.map(s => s.resource))].sort(), [scopes]);
  const sources = useMemo(() => [...new Set(scopes.map(s => s.source).filter(Boolean))].sort(), [scopes]);

  const sourceBadgeVariant = (source?: string) => {
    if (!source) return 'default';
    if (source === 'platform') return 'system';
    if (source === 'extension') return 'scope';
    return 'default';
  };

  const createScope = async () => {
    if (!form.resource || !form.action) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/scopes', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        toast('Scope created');
        setShowCreate(false);
        setForm({ resource: '', action: '', display_name: '', description: '' });
        onRefresh();
      } else {
        const err = await res.json().catch(() => ({}));
        toast(err.detail || 'Failed to create scope', 'error');
      }
    } catch { toast('Network error', 'error'); }
    setSaving(false);
  };

  if (loading) return <LoadingSkeleton lines={5} />;

  return (
    <div className="h-full flex flex-col">
      <CardList
        items={scopes}
        getId={(s) => s.id}
        searchFn={(s, q) => {
          const lq = q.toLowerCase();
          return (s.scope?.toLowerCase().includes(lq) || s.display_name?.toLowerCase().includes(lq)) ?? false;
        }}
        filterOptions={[
          {
            key: 'resource',
            label: 'All Resources',
            values: resources.map(r => ({ value: r, label: r })),
          },
          {
            key: 'source',
            label: 'All Sources',
            values: sources.map(s => ({ value: s!, label: s! })),
          },
        ]}
        filterFn={(s, filters) => {
          if (filters.resource && s.resource !== filters.resource) return false;
          if (filters.source && s.source !== filters.source) return false;
          return true;
        }}
        focusId={focusTarget}
        createLabel="New Scope"
        onCreate={() => setShowCreate(true)}
        emptyMessage="No scopes match filters"
        renderCollapsed={(s) => (
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm text-blue-400 font-mono truncate">{s.scope}</span>
            {s.display_name && (
              <span className="text-xs text-zinc-500 truncate hidden sm:inline">{s.display_name}</span>
            )}
            {s.source && <Badge label={s.source} variant={sourceBadgeVariant(s.source)} size="sm" />}
            {s.is_system && (
              <svg className="w-3 h-3 text-yellow-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            )}
          </div>
        )}
        renderExpanded={(s) => (
          <div className="space-y-2 pt-2">
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              <div className="flex gap-2">
                <span className="text-zinc-500 w-16">Resource:</span>
                <span className="text-zinc-300 font-mono">{s.resource}</span>
              </div>
              <div className="flex gap-2">
                <span className="text-zinc-500 w-16">Action:</span>
                <span className="text-zinc-300 font-mono">{s.action}</span>
              </div>
              <div className="flex gap-2">
                <span className="text-zinc-500 w-16">Source:</span>
                <span className="text-zinc-300">{s.source || 'N/A'}{s.source_id ? ` (${s.source_id})` : ''}</span>
              </div>
              <div className="flex gap-2">
                <span className="text-zinc-500 w-16">System:</span>
                {s.is_system ? (
                  <span className="px-1.5 py-0.5 bg-yellow-900/30 border border-yellow-800/50 rounded text-[10px] text-yellow-400">Protected</span>
                ) : (
                  <span className="text-zinc-500">No</span>
                )}
              </div>
            </div>
            {s.description && (
              <div className="text-xs">
                <span className="text-zinc-500">Description: </span>
                <span className="text-zinc-300">{s.description}</span>
              </div>
            )}
          </div>
        )}
      />

      {/* Create Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create Scope">
        <div className="space-y-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Resource</label>
            <input placeholder="e.g. cases, extensions, billing" value={form.resource} onChange={e => setForm({...form, resource: e.target.value})}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Action</label>
            <input placeholder="e.g. read, write, delete, admin" value={form.action} onChange={e => setForm({...form, action: e.target.value})}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Display Name</label>
            <input placeholder="e.g. Read Cases" value={form.display_name} onChange={e => setForm({...form, display_name: e.target.value})}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none" />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Description</label>
            <input placeholder="What this scope grants access to" value={form.description} onChange={e => setForm({...form, description: e.target.value})}
 className="field-chrome w-full px-3 py-2 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none" />
          </div>
          <div className="bg-zinc-800/50 rounded-lg px-3 py-2 border border-zinc-700">
            <p className="text-xs text-zinc-500">Preview: <span className="text-zinc-300 font-mono">{form.resource && form.action ? `${form.resource}:${form.action}` : '...'}</span></p>
          </div>
          <div className="flex gap-2 pt-2">
            <button onClick={createScope} disabled={saving || !form.resource || !form.action}
              className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-sm font-medium transition-colors">
              {saving ? 'Creating...' : 'Create Scope'}
            </button>
            <button onClick={() => setShowCreate(false)}
              className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-sm transition-colors">Cancel</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
