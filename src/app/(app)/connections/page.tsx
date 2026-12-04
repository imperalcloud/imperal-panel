'use client';
import { useCallback, useEffect, useState } from 'react';
import ConnectionsList, { type Connection } from '@/components/connections/ConnectionsList';
import AddConnectionModal from '@/components/connections/AddConnectionModal';

export default function ConnectionsPage() {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [notEntitled, setNotEntitled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/connections');
      if (res.status === 403) {
        setNotEntitled(true);
        setConnections([]);
        return;
      }
      if (!res.ok) {
        setError('Failed to load connections.');
        return;
      }
      const data = await res.json();
      setConnections(data.connections || []);
    } catch {
      setError('Failed to load connections.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="h-full overflow-y-auto bg-app text-body">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex items-center justify-between gap-3 mb-1">
          <h1 className="text-xl font-semibold">Connections, your servers &amp; tools</h1>
          <button
            onClick={() => setModalOpen(true)}
            disabled={notEntitled}
            className="shrink-0 px-3 py-1.5 bg-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-xs font-medium transition-colors"
          >
            Add connection
          </button>
        </div>
        <p className="text-xs text-muted mb-6">
          Register your own servers. Webbee can run commands on them from chat, Telegram, or the terminal
          every command asks you first.
        </p>

        {notEntitled && (
          <div className="mb-4 px-3 py-2 rounded-lg text-xs font-medium bg-warning/15 text-warning border border-warning/30">
            Connections are not available on your plan.
          </div>
        )}
        {error && (
          <div className="mb-4 px-3 py-2 rounded-lg text-xs font-medium bg-danger/15 text-danger border border-danger/30">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted">
            <div className="animate-spin w-4 h-4 border-2 border-default border-t-primary rounded-full" />
            Loading...
          </div>
        ) : !notEntitled && !error ? (
          <ConnectionsList connections={connections} onChanged={load} />
        ) : null}
      </div>

      <AddConnectionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={() => {
          setModalOpen(false);
          load();
        }}
      />
    </div>
  );
}
