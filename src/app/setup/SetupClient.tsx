'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

const EXT_ICONS: Record<string, string> = { sharelock: '🔍' };
const EXT_COLORS: Record<string, string> = { sharelock: 'from-blue-950/60 to-gray-900' };

interface Ext {
  id: string;
  display_name: string;
  description: string;
  version: string;
  manifest: { tools: Array<{ id: string; name: string }> };
}

export default function SetupClient({ extensions, userId }: { extensions: Ext[]; userId: string }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set(extensions.map(e => e.id)));
  const [loading, setLoading] = useState(false);

  function toggleExt(id: string) {
    setSelected(prev => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id); else s.add(id);
      return s;
    });
  }

  async function handleStart() {
    if (selected.size === 0) return;
    setLoading(true);
    try {
      await Promise.all(
        Array.from(selected).map(extId =>
          fetch('/api/marketplace/activate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ext_id: extId, action: 'activate' }),
          })
        )
      );
      router.push('/assistant');
    } catch {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        {extensions.map(ext => (
          <button
            key={ext.id}
            onClick={() => toggleExt(ext.id)}
            className={`text-left rounded-2xl bg-gradient-to-br ${EXT_COLORS[ext.id] ?? 'from-gray-900 to-gray-950'} border-2 p-5 transition-all ${
              selected.has(ext.id)
                ? 'border-blue-500 shadow-lg shadow-blue-900/20'
                : 'border-gray-800 hover:border-gray-600'
            }`}
          >
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-gray-800/80 flex items-center justify-center text-xl">
                {EXT_ICONS[ext.id] ?? '🧩'}
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-body text-sm">{ext.display_name}</h3>
                <span className="text-xs text-gray-500">v{ext.version} · {ext.manifest.tools.length} tools</span>
              </div>
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${
                selected.has(ext.id) ? 'bg-blue-500 border-blue-500' : 'border-gray-600'
              }`}>
                {selected.has(ext.id) && <span className="text-body text-xs font-bold">✓</span>}
              </div>
            </div>
            <p className="text-gray-400 text-xs leading-relaxed">{ext.description}</p>
          </button>
        ))}
      </div>

      <div className="flex flex-col items-center gap-3">
        <button
          onClick={handleStart}
          disabled={selected.size === 0 || loading}
          className="w-full max-w-xs py-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm disabled:opacity-40 transition-all shadow-lg shadow-blue-900/30"
        >
          {loading ? 'Setting up...' : `Start with ${selected.size} extension${selected.size !== 1 ? 's' : ''} →`}
        </button>
        <p className="text-xs text-gray-600">You can change extensions anytime from the Marketplace</p>
      </div>
    </>
  );
}
