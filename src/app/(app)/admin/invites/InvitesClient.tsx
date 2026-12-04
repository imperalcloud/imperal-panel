'use client';
import { useState, useEffect } from 'react';

interface Invite {
  id: number; email: string | null; status: string;
  expires_at: string; used_at: string | null;
}

export default function AdminInvitesClient() {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const [days, setDays] = useState(7);
  const [creating, setCreating] = useState(false);
  const [newInviteUrl, setNewInviteUrl] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadInvites(); }, []);

  async function loadInvites() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/invites');
      if (res.ok) {
        const data = await res.json();
        setInvites(Array.isArray(data) ? data : []);
      }
    } finally {
      setLoading(false);
    }
  }

  async function create() {
    setCreating(true);
    setNewInviteUrl('');
    try {
      const res = await fetch('/api/admin/invites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newEmail.trim() || undefined, expires_in_days: days }),
      });
      const data = await res.json();
      if (data.invite_url) setNewInviteUrl(data.invite_url);
      setNewEmail('');
      await loadInvites();
    } finally {
      setCreating(false);
    }
  }

  async function revoke(id: number) {
    if (!confirm('Revoke this invite?')) return;
    await fetch(`/api/admin/invites/${id}`, { method: 'DELETE' });
    await loadInvites();
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">Invites</h1>
      <div className="bg-gray-900 rounded-xl border border-gray-800 p-4 mb-6">
        <h2 className="text-sm font-semibold text-gray-300 mb-3">Create Invite Link</h2>
        <div className="flex gap-3 flex-wrap">
          <input value={newEmail} onChange={e => setNewEmail(e.target.value)}
 placeholder="Email (optional: leave blank for any)"
 className="field-chrome flex-1 min-w-48 px-3 py-2 border rounded-lg text-body text-sm focus:outline-none focus:border-blue-500" />
          <select value={days} onChange={e => setDays(Number(e.target.value))}
            className="px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-body text-sm">
            {[1, 3, 7, 30].map(d => <option key={d} value={d}>{d} days</option>)}
          </select>
          <button onClick={create} disabled={creating}
            className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm rounded-lg font-medium disabled:opacity-50 transition-colors">
            {creating ? 'Creating...' : 'Create Invite'}
          </button>
        </div>
        {newInviteUrl && (
          <div className="mt-3 flex items-center gap-2 p-3 bg-gray-800 rounded-lg">
            <span className="text-green-400 text-sm flex-shrink-0">✓</span>
            <code className="text-xs text-gray-300 break-all flex-1">{newInviteUrl}</code>
            <button
              onClick={() => { navigator.clipboard.writeText(newInviteUrl); }}
              className="text-blue-400 hover:text-blue-300 text-xs flex-shrink-0 ml-2">Copy</button>
          </div>
        )}
      </div>
      {loading ? (
        <p className="text-gray-400 text-sm">Loading invites...</p>
      ) : invites.length === 0 ? (
        <p className="text-gray-600 text-sm">No invites created yet.</p>
      ) : (
        <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 text-gray-400 text-left text-xs uppercase tracking-wide">
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Expires</th>
                <th className="px-4 py-3">Used At</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {invites.map(inv => (
                <tr key={inv.id} className="border-b border-gray-800 hover:bg-gray-800 transition-colors">
                  <td className="px-4 py-3 text-gray-300">{inv.email || <span className="text-gray-500 italic">any email</span>}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      inv.status === 'active' ? 'bg-green-900 text-green-300' :
                      inv.status === 'used' ? 'bg-gray-800 text-gray-500' :
                      'bg-red-950 text-red-400'
                    }`}>{inv.status}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{new Date(inv.expires_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{inv.used_at ? new Date(inv.used_at).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-3">
                    {inv.status === 'active' && (
                      <button onClick={() => revoke(inv.id)} className="text-red-500 hover:text-red-400 text-xs transition-colors">Revoke</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
