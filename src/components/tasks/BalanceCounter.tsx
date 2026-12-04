'use client';

import { useState, useEffect } from 'react';
import { useEvent } from '@/lib/use-events';
import CreditsIcon from '@/components/CreditsIcon';

interface BalanceStats {
  balance: number;
  plan: string;
  status: string;
  cap: number;
  included_tokens: number;
}

interface Props {
  compact?: boolean;
}

/**
 * BalanceCounter, live wallet balance in the System Tray.
 * Replaces ActionCounter (which moved to System Monitor). Color logic:
 *   - green: balance > 50% of included_tokens (or any positive balance for free plans without cap)
 *   - yellow: < 50% remaining
 *   - red: < 5% remaining or balance == 0
 */
export default function BalanceCounter({ compact = false }: Props) {
  const [stats, setStats] = useState<BalanceStats | null>(null);
  const [error, setError] = useState(false);

  function refreshStats() {
    fetch('/api/billing/balance')
      .then(r => {
        if (!r.ok) throw new Error('Failed');
        return r.json();
      })
      .then(data => { setStats(data); setError(false); })
      .catch(() => { if (!stats) setError(true); });
  }

  useEffect(() => {
    refreshStats();
  }, []);

  // Refresh on any extension action (deduct/credit flows through scope=*)
  useEvent('*', () => {
    refreshStats();
  });

  useEffect(() => {
    const interval = setInterval(refreshStats, 30_000);
    return () => clearInterval(interval);
  }, []);

  const loading = !stats && !error;
  const balance = stats?.balance ?? 0;
  const included = stats?.included_tokens ?? 0;
  const hasReference = included > 0;
  const pctRemaining = hasReference ? (balance / included) * 100 : null;

  // Color logic: red < 5% (or 0), yellow < 50%, green otherwise.
  // For plans without included_tokens (cap=0), use absolute thresholds:
  //   red < 100, yellow < 1000, green ≥ 1000.
  let tone: 'green' | 'yellow' | 'red' = 'green';
  if (hasReference && pctRemaining !== null) {
    if (pctRemaining < 5 || balance === 0) tone = 'red';
    else if (pctRemaining < 50) tone = 'yellow';
  } else {
    if (balance === 0) tone = 'red';
    else if (balance < 1000) tone = 'yellow';
  }

  const toneText = {
    green: 'text-emerald-400',
    yellow: 'text-yellow-400',
    red: 'text-red-400',
  }[tone];
  const toneIcon = {
    green: 'text-emerald-400',
    yellow: 'text-yellow-400',
    red: 'text-red-400',
  }[tone];

  if (compact) {
    if (loading || error || !stats) {
      return <span className="text-[10px] tabular-nums text-zinc-600">&mdash;</span>;
    }
    const compactText =
      balance >= 1_000_000
        ? `${(balance / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
        : balance >= 1_000
          ? `${(balance / 1_000).toFixed(1).replace(/\.0$/, '')}K`
          : String(balance);
    return (
      <span title={`Credit balance: ${balance.toLocaleString()} · plan: ${stats.plan}`} className={`flex items-center gap-0.5 text-[10px] tabular-nums ${toneText}`}>
        <CreditsIcon className={`w-3 h-3 ${toneIcon}`} />
        {compactText}
      </span>
    );
  }

  return (
    <div className="px-3 py-2.5">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] text-zinc-500 uppercase tracking-wider font-medium">Credit balance</span>
        {loading ? (
          <span className="text-xs tabular-nums font-medium text-zinc-600">&mdash;</span>
        ) : error || !stats ? (
          <span className="text-xs tabular-nums font-medium text-zinc-600">&mdash;</span>
        ) : (
          <span className={`text-xs tabular-nums font-medium ${toneText}`}>
            {balance.toLocaleString()} {hasReference && `/ ${included.toLocaleString()}`}
          </span>
        )}
      </div>
      {hasReference && stats && (
        <div className="h-1.5 bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              tone === 'green' ? 'bg-emerald-500' : tone === 'yellow' ? 'bg-yellow-500' : 'bg-red-500'
            }`}
            style={{ width: `${Math.min(pctRemaining ?? 0, 100)}%` }}
          />
        </div>
      )}
    </div>
  );
}
