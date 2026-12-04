'use client';
import { useEvent } from '@/lib/use-events';
import { useState, useCallback, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Tooltip from '@/components/chat/Tooltip';

interface Props { initialCount: number; }

export default function AutomationsBadge({ initialCount }: Props) {
  const pathname = usePathname();
  const [count, setCount] = useState(initialCount);

  // Sync when parent fetches fresh data and passes updated initialCount
  useEffect(() => {
    setCount(initialCount);
  }, [initialCount]);

  useEvent('automation', useCallback(() => {
    fetch('/api/automations')
      .then(r => r.ok ? r.json() : [])
      .then(rules => {
        const list = Array.isArray(rules) ? rules : [];
        setCount(list.filter((r: any) => r.status === 'active').length);
      })
      .catch(() => {});
  }, []));

  if (count === 0) return null;

  return (
    <Tooltip text={`${count} active AI Cloud Agent${count !== 1 ? 's' : ''}`} side="bottom">
      <Link
        href="/ai-cloud-agents"
        className={`h-6 px-1 sm:px-1.5 flex items-center justify-center rounded-md transition-colors ${pathname === "/ai-cloud-agents" ? "bg-zinc-700/60" : "hover:bg-zinc-700/50"}`}
      >
        <span className="flex items-center gap-0.5 text-xs text-zinc-400">
          <svg className={`w-3 h-3 ${pathname === "/ai-cloud-agents" ? "text-purple-300" : "text-purple-400"}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 8V4H8"/><rect width="16" height="12" x="4" y="8" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/></svg>
          <span className="tabular-nums">{count}</span>
        </span>
      </Link>
    </Tooltip>
  );
}
