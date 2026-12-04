'use client';
import { useState } from 'react';
import { Loader2, Trash2, Zap } from 'lucide-react';
import { Surface, Pill, type PillVariant } from '@/components/primitives';

export interface Connection {
  id: string;
  kind: string;
  endpoint: string;
  label: string | null;
  status: string;
  username: string | null;
  created_at: string;
  last_ok_at: string | null;
}

interface Props {
  connections: Connection[];
  onChanged: () => void;
}

const STATUS_VARIANT: Record<string, PillVariant> = {
  connected: 'success',
  pending: 'neutral',
  error: 'danger',
};

function StatusPill({ status }: { status: string }) {
  return (
    <Pill variant={STATUS_VARIANT[status] || 'neutral'} size="sm" className="capitalize">
      {status}
    </Pill>
  );
}

export default function ConnectionsList({ connections, onChanged }: Props) {
  const [testingId, setTestingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [results, setResults] = useState<Record<string, string>>({});

  async function handleTest(id: string) {
    setTestingId(id);
    setResults(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      const res = await fetch(`/api/connections/${id}/test`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      setResults(prev => ({ ...prev, [id]: data.ok ? (data.detail || 'Reachable') : (data.detail || 'Unreachable') }));
      onChanged();
    } catch {
      setResults(prev => ({ ...prev, [id]: 'Unreachable' }));
    } finally {
      setTestingId(null);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Disconnect this target? Webbee will no longer be able to reach it.')) return;
    setDeletingId(id);
    try {
      await fetch(`/api/connections/${id}`, { method: 'DELETE' });
      onChanged();
    } finally {
      setDeletingId(null);
    }
  }

  if (connections.length === 0) {
    return (
      <Surface tier={1} bordered className="rounded-xl p-6 text-center">
        <p className="text-sm text-body">No connections yet.</p>
        <p className="text-xs text-muted mt-1">
          Add an SSH target so Webbee can run commands on it, every run asks you first.
        </p>
      </Surface>
    );
  }

  return (
    <ul className="space-y-2" aria-label="Connections">
      {connections.map(c => (
        <Surface
          key={c.id}
          as="li"
          tier={1}
          bordered
          className="rounded-xl p-4 flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-body truncate">{c.label || c.endpoint}</span>
              <StatusPill status={c.status} />
            </div>
            <p className="text-xs text-muted mt-0.5 truncate">
              {c.username ? `${c.username}@` : ''}{c.endpoint}
            </p>
            {results[c.id] && <p className="text-xs text-muted mt-1">{results[c.id]}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => handleTest(c.id)}
              disabled={testingId === c.id}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-default text-muted hover:text-info hover:border-info/40 text-xs transition-colors disabled:opacity-40"
            >
              {testingId === c.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Zap className="w-3.5 h-3.5" />
              )}
              Test
            </button>
            <button
              onClick={() => handleDelete(c.id)}
              disabled={deletingId === c.id}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-default text-muted hover:text-danger hover:border-danger/40 text-xs transition-colors disabled:opacity-40"
            >
              {deletingId === c.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              Disconnect
            </button>
          </div>
        </Surface>
      ))}
    </ul>
  );
}
