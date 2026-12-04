'use client';

import { useEffect, useState, useMemo } from 'react';

interface ScopeDef {
  id: string;
  resource: string;
  action: string;
  scope: string;
  description?: string;
  source?: string;
}

interface Props {
  selected: string[];
  onChange: (scopes: string[]) => void;
  readonly?: boolean;
}

export default function DynamicScopeBuilder({ selected, onChange, readonly = false }: Props) {
  const [scopeDefs, setScopeDefs] = useState<ScopeDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/scopes')
      .then(r => {
        if (!r.ok) throw new Error(`Failed to load scopes: ${r.status}`);
        return r.json();
      })
      .then((data: ScopeDef[]) => {
        setScopeDefs(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(err => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  // Group scopes by resource, collect unique actions
  const { groups, allActions } = useMemo(() => {
    const resourceMap = new Map<string, Set<string>>();
    for (const s of scopeDefs) {
      if (!resourceMap.has(s.resource)) resourceMap.set(s.resource, new Set());
      resourceMap.get(s.resource)!.add(s.action);
    }
    const actionSet = new Set<string>();
    for (const actions of resourceMap.values()) {
      for (const a of actions) actionSet.add(a);
    }
    const ordered = ['read', 'write', 'delete', 'admin', 'assign'];
    const sorted = [...actionSet].sort((a, b) => {
      const ai = ordered.indexOf(a);
      const bi = ordered.indexOf(b);
      if (ai === -1 && bi === -1) return a.localeCompare(b);
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    });
    const grps = [...resourceMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([resource, actions]) => ({ resource, actions: [...actions] }));
    return { groups: grps, allActions: sorted };
  }, [scopeDefs]);

  const hasScope = (scope: string) =>
    selected.includes(scope) || selected.includes('*') || selected.includes(`${scope.split(':')[0]}:*`);

  const toggle = (scope: string) => {
    if (readonly) return;
    if (selected.includes(scope)) onChange(selected.filter(s => s !== scope));
    else onChange([...selected, scope]);
  };

  const toggleWildcard = (resource: string) => {
    if (readonly) return;
    const wc = `${resource}:*`;
    if (selected.includes(wc)) {
      onChange(selected.filter(s => s !== wc && !s.startsWith(`${resource}:`)));
    } else {
      const cleaned = selected.filter(s => !s.startsWith(`${resource}:`));
      onChange([...cleaned, wc]);
    }
  };

  if (loading) {
    return (
      <div className="bg-gray-800/50 rounded-xl border border-gray-700 p-6">
        <div className="animate-pulse flex items-center gap-2">
          <div className="h-4 w-4 rounded-full bg-gray-700" />
          <div className="h-4 w-32 rounded bg-gray-700" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-gray-800/50 rounded-xl border border-red-700/50 p-4">
        <p className="text-sm text-red-400">Failed to load scopes: {error}</p>
      </div>
    );
  }

  if (selected.includes('*')) {
    return (
      <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
        <p className="text-sm text-yellow-400 font-medium">Full Access (*)</p>
        <p className="text-xs text-gray-500 mt-1">This role has unrestricted access to all resources.</p>
      </div>
    );
  }

  if (groups.length === 0) {
    return (
      <div className="bg-gray-800/50 rounded-xl border border-gray-700 p-4">
        <p className="text-sm text-gray-400">No scopes registered yet.</p>
      </div>
    );
  }

  return (
    <div className="bg-gray-800/50 rounded-xl border border-gray-700 overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-700">
            <th className="px-4 py-2 text-left text-xs text-gray-400 uppercase tracking-wide">Resource</th>
            <th className="px-2 py-2 text-center text-xs text-gray-400 uppercase">All</th>
            {allActions.map(a => (
              <th key={a} className="px-2 py-2 text-center text-xs text-gray-400 uppercase">{a}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map(g => (
            <tr key={g.resource} className="border-b border-gray-700/50 hover:bg-gray-800/50">
              <td className="px-4 py-2 text-gray-200 font-medium">{g.resource}</td>
              <td className="px-2 py-2 text-center">
                <input
                  type="checkbox"
                  checked={selected.includes(`${g.resource}:*`)}
                  onChange={() => toggleWildcard(g.resource)}
                  disabled={readonly}
                  className="rounded border-gray-600 bg-gray-700 text-blue-500 focus:ring-blue-500 focus:ring-offset-0"
                />
              </td>
              {allActions.map(action => (
                <td key={action} className="px-2 py-2 text-center">
                  {g.actions.includes(action) ? (
                    <input
                      type="checkbox"
                      checked={hasScope(`${g.resource}:${action}`)}
                      onChange={() => toggle(`${g.resource}:${action}`)}
                      disabled={readonly || selected.includes(`${g.resource}:*`)}
                      className="rounded border-gray-600 bg-gray-700 text-blue-500 focus:ring-blue-500 focus:ring-offset-0"
                    />
                  ) : (
                    <span className="text-subtle">-</span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
