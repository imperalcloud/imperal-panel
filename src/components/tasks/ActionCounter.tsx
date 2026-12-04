'use client';

import { useState, useEffect, useRef } from 'react';
import { useEvent } from '@/lib/use-events';

interface ActionStats {
  used: number;
  limit: number;
  period: string;
}

interface Props {
  compact?: boolean;
}

export default function ActionCounter({ compact = false }: Props) {
  const [stats, setStats] = useState<ActionStats | null>(null);
  const [error, setError] = useState(false);
  const fetchRef = useRef(false);

  function refreshStats() {
    fetch('/api/actions/stats')
      .then(r => {
        if (!r.ok) throw new Error('Failed');
        return r.json();
      })
      .then(data => { setStats(data); setError(false); })
      .catch(() => { if (!stats) setError(true); });
  }

  // Initial fetch
  useEffect(() => {
    refreshStats();
  }, []);

  // Live update on ANY extension action (scope=* catches email, admin, case, notes, etc.)
  useEvent('*', () => {
    refreshStats();
  });

  // Polling fallback: re-fetch every 30s to cover any missed SSE events
  useEffect(() => {
    const interval = setInterval(refreshStats, 30_000);
    return () => clearInterval(interval);
  }, []);

  const loading = !stats && !error;
  const hasLimit = stats ? stats.limit > 0 : false;
  const percentage = hasLimit && stats ? Math.min((stats.used / stats.limit) * 100, 100) : 0;
  const isHigh = hasLimit && percentage > 80;

  if (compact) {
    if (loading || error || !stats) {
      return (
        <span className="text-[10px] tabular-nums text-zinc-600">&mdash;</span>
      );
    }
    return (
      <span title="Actions performed this month" className={`flex items-center gap-0.5 text-[10px] tabular-nums ${isHigh ? 'text-yellow-400' : 'text-zinc-500'}`}>
        <svg className="w-3 h-3 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
        {stats.used}{hasLimit ? `/${stats.limit}` : ''}
      </span>
    );
  }

  return (
    <div className="px-3 py-2.5">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Actions this month</span>
        {loading ? (
          <span className="text-xs tabular-nums font-medium text-zinc-600">&mdash;</span>
        ) : error || !stats ? (
          <span className="text-xs tabular-nums font-medium text-zinc-600">&mdash;</span>
        ) : (
          <span className={`text-xs tabular-nums font-medium ${isHigh ? 'text-yellow-400' : 'text-zinc-300'}`}>
            {stats.used}{hasLimit ? ` / ${stats.limit}` : ' actions'}
          </span>
        )}
      </div>
      {hasLimit && stats && (
        <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isHigh ? 'bg-yellow-500' : 'bg-blue-500'
            }`}
            style={{ width: `${percentage}%` }}
          />
        </div>
      )}
      {(loading || error) && (
        <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
          <div className="h-full w-0 rounded-full bg-zinc-700" />
        </div>
      )}
    </div>
  );
}
