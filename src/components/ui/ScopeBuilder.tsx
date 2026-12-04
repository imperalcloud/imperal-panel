'use client';

const SCOPE_GROUPS = [
  { resource: 'cases', actions: ['read', 'write', 'delete', 'assign'] },
  { resource: 'extensions', actions: ['read', 'write', 'admin'] },
  { resource: 'users', actions: ['read', 'write', 'admin'] },
  { resource: 'roles', actions: ['read', 'write'] },
  { resource: 'billing', actions: ['read', 'write'] },
  { resource: 'settings', actions: ['read', 'write'] },
];

interface Props {
  scopes: string[];
  onChange: (scopes: string[]) => void;
  readonly?: boolean;
}

export default function ScopeBuilder({ scopes, onChange, readonly = false }: Props) {
  const hasScope = (scope: string) => scopes.includes(scope) || scopes.includes('*') || scopes.includes(`${scope.split('.')[0]}.*`);

  const toggle = (scope: string) => {
    if (readonly) return;
    if (scopes.includes(scope)) onChange(scopes.filter(s => s !== scope));
    else onChange([...scopes, scope]);
  };

  const toggleWildcard = (resource: string) => {
    if (readonly) return;
    const wc = `${resource}.*`;
    if (scopes.includes(wc)) {
      onChange(scopes.filter(s => s !== wc && !s.startsWith(`${resource}.`)));
    } else {
      const cleaned = scopes.filter(s => !s.startsWith(`${resource}.`));
      onChange([...cleaned, wc]);
    }
  };

  if (scopes.includes('*')) {
    return (
      <div className="bg-gray-800 rounded-xl p-4 border border-gray-700">
        <p className="text-sm text-yellow-400 font-medium">Full Access (*)</p>
        <p className="text-xs text-gray-500 mt-1">This role has unrestricted access to all resources.</p>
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
            {['read', 'write', 'delete', 'admin', 'assign'].map(a => (
              <th key={a} className="px-2 py-2 text-center text-xs text-gray-400 uppercase">{a}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SCOPE_GROUPS.map(g => (
            <tr key={g.resource} className="border-b border-gray-700/50 hover:bg-gray-800/50">
              <td className="px-4 py-2 text-gray-200 font-medium">{g.resource}</td>
              <td className="px-2 py-2 text-center">
                <input type="checkbox" checked={scopes.includes(`${g.resource}.*`)}
                  onChange={() => toggleWildcard(g.resource)} disabled={readonly}
                  className="rounded border-gray-600 bg-gray-700 text-blue-500 focus:ring-blue-500 focus:ring-offset-0" />
              </td>
              {['read', 'write', 'delete', 'admin', 'assign'].map(action => (
                <td key={action} className="px-2 py-2 text-center">
                  {g.actions.includes(action) ? (
                    <input type="checkbox" checked={hasScope(`${g.resource}.${action}`)}
                      onChange={() => toggle(`${g.resource}.${action}`)} disabled={readonly || scopes.includes(`${g.resource}.*`)}
                      className="rounded border-gray-600 bg-gray-700 text-blue-500 focus:ring-blue-500 focus:ring-offset-0" />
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
