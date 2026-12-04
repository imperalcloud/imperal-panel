'use client';

import { useState, useEffect } from 'react';
import AppIcon from '@/components/AppIcon';

interface ProcessData {
  name: string;
  app_id?: string;
  status: 'running' | 'idle' | 'error';
  last_run: string | null;
  interval: string | null;
  interval_s?: number;
  started_at?: string | null;
  description?: string;
}

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 0) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

/** Parse interval string like "Every 60s" or "Every 5m" to seconds */
function parseIntervalToSeconds(interval: string | null, interval_s?: number): number | null {
  if (interval_s && interval_s > 0) return interval_s;
  if (!interval) return null;
  const match = interval.match(/(\d+)\s*(s|m|h)/i);
  if (!match) return null;
  const val = parseInt(match[1]);
  const unit = match[2].toLowerCase();
  if (unit === 's') return val;
  if (unit === 'm') return val * 60;
  if (unit === 'h') return val * 3600;
  return null;
}

function nextRefreshText(lastRun: string | null, interval: string | null, interval_s?: number): string | null {
  if (!lastRun) return null;
  const intervalSec = parseIntervalToSeconds(interval, interval_s);
  if (!intervalSec) return null;
  const lastRunTime = new Date(lastRun).getTime();
  const nextRunTime = lastRunTime + intervalSec * 1000;
  const remainingSec = Math.floor((nextRunTime - Date.now()) / 1000);
  if (remainingSec <= 0) return 'now';
  if (remainingSec < 60) return `in ${remainingSec}s`;
  if (remainingSec < 3600) return `in ${Math.floor(remainingSec / 60)}m ${remainingSec % 60}s`;
  return `in ${Math.floor(remainingSec / 3600)}h`;
}

export type { ProcessData };

export default function ProcessCard({ process }: { process: ProcessData }) {
  const isRunning = process.status === 'running';
  const isError = process.status === 'error';

  // Tick every second to update countdown
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const nextRefresh = isRunning ? nextRefreshText(process.last_run, process.interval, process.interval_s) : null;

  // Running for: calculated from started_at or first_seen
  let runningFor: string | null = null;
  if (isRunning && process.started_at) {
    const sec = Math.floor((Date.now() - new Date(process.started_at).getTime()) / 1000);
    if (sec > 0) runningFor = formatDuration(sec);
  }

  return (
    <div className="px-3 py-2.5 border-b border-zinc-800/50 last:border-b-0 hover:bg-zinc-800/30 transition-colors">
      <div className="flex items-center gap-2.5">
        {/* Status dot */}
        <div className="shrink-0">
          <div className={`w-2 h-2 rounded-full ${
            isRunning ? 'bg-green-400 shadow-sm shadow-green-400/50' :
            isError ? 'bg-red-400' : 'bg-zinc-600'
          }`} />
        </div>

        {/* App icon, single source (shared icon renderer); only for app-backed processes */}
        {process.app_id && (
          <AppIcon
            appId={process.app_id}
            displayName={process.name}
            className="w-7 h-7 rounded-md shrink-0"
          />
        )}

        {/* Content */}
        <div className="flex-1 min-w-0">
          <p className="text-xs text-gray-200 truncate">{process.name}</p>
          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
            <span className={`text-[10px] ${isRunning ? 'text-green-400' : isError ? 'text-red-400' : 'text-zinc-500'}`}>
              {process.status}
            </span>
            {process.last_run && (
              <>
                <span className="text-[10px] text-zinc-600">&middot;</span>
                <span className="text-[10px] text-zinc-500">{timeAgo(process.last_run)}</span>
              </>
            )}
            {runningFor && (
              <>
                <span className="text-[10px] text-zinc-600">&middot;</span>
                <span className="text-[10px] text-zinc-500">{runningFor}</span>
              </>
            )}
            {nextRefresh && (
              <>
                <span className="text-[10px] text-zinc-600">&middot;</span>
                <span className="text-[10px] text-blue-400/70">next {nextRefresh}</span>
              </>
            )}
            {process.interval && (
              <>
                <span className="text-[10px] text-zinc-600">&middot;</span>
                <span className="text-[10px] text-zinc-500">{process.interval}</span>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
