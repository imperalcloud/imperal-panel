'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useSSEStatus } from '@/lib/use-events';
import Tooltip from '@/components/chat/Tooltip';

export default function NeuralOrb() {
  const sseStatus = useSSEStatus();
  const [expanded, setExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const statusConfig = useMemo(() => {
    if (sseStatus === 'connected') {
      return {
        tooltip: 'Connected · All systems operational',
        headline: 'All Systems Operational',
        sublabel: 'Cloud node synchronized via real-time stream',
        dotColor: 'bg-emerald-400',
        glowColor: 'shadow-[0_0_8px_rgba(52,211,153,0.9)]',
        pingColor: 'bg-emerald-400',
        pulse: false,
        badgeText: 'Online',
        badgeClass: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
      };
    }
    if (sseStatus === 'reconnecting') {
      return {
        tooltip: 'Reconnecting to cloud node...',
        headline: 'Reconnecting to Cloud...',
        sublabel: 'Restoring real-time event pipeline',
        dotColor: 'bg-amber-400',
        glowColor: 'shadow-[0_0_8px_rgba(251,191,36,0.9)]',
        pingColor: 'bg-amber-400',
        pulse: true,
        badgeText: 'Connecting',
        badgeClass: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
      };
    }
    return {
      tooltip: 'Offline · Connection lost',
      headline: 'Offline',
      sublabel: 'Check network connectivity',
      dotColor: 'bg-rose-400',
      glowColor: 'shadow-[0_0_8px_rgba(248,113,113,0.9)]',
      pingColor: 'bg-rose-400',
      pulse: false,
      badgeText: 'Offline',
      badgeClass: 'bg-rose-500/10 text-rose-400 border border-rose-500/20',
    };
  }, [sseStatus]);

  // Click outside & Escape dismissal
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [expanded]);

  return (
    <div className="relative inline-flex items-center" ref={containerRef}>
      {/* Pure, clean indicator with instant hover tooltip */}
      <Tooltip text={statusConfig.tooltip} side="bottom">
        <button
          onClick={() => setExpanded((v) => !v)}
          aria-label={statusConfig.tooltip}
          aria-expanded={expanded}
          className="group relative flex h-7 w-7 items-center justify-center rounded-full transition-all duration-150 hover:bg-white/[0.08] active:scale-95 focus:outline-none"
        >
          <span className="relative flex h-2 w-2 items-center justify-center">
            {statusConfig.pulse && (
              <span className={`absolute inline-flex h-full w-full rounded-full ${statusConfig.pingColor} opacity-75 animate-ping`} />
            )}
            <span className={`relative inline-flex h-2 w-2 rounded-full ${statusConfig.dotColor} ${statusConfig.glowColor}`} />
          </span>
        </button>
      </Tooltip>

      {/* Spacious 2030 Glassmorphism Status Card */}
      {expanded && (
        <div className="absolute right-0 top-full mt-2 w-72 z-50 rounded-2xl glass-panel-elevated p-4 text-zinc-100 animate-spring-pop shadow-[0_20px_50px_rgba(0,0,0,0.7)] border border-white/10">
          {/* Header */}
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/[0.08]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-lg shrink-0">🐝</span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white tracking-tight truncate">
                  Imperal Cloud OS
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {statusConfig.headline}
                </div>
              </div>
            </div>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ml-2 ${statusConfig.badgeClass}`}>
              {statusConfig.badgeText}
            </span>
          </div>

          {/* Metrics & Services Grid */}
          <div className="space-y-2 mb-3">
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-xs">
              <span className="text-zinc-400 shrink-0 font-medium">Core Services</span>
              <span className="font-medium text-emerald-400 flex items-center gap-1.5 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)] shrink-0" />
                Healthy & Active
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-xs">
              <span className="text-zinc-400 shrink-0 font-medium">Webbee Brain</span>
              <span className="font-medium text-sky-400 truncate">Agentic AI Ready</span>
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-xs">
              <span className="text-zinc-400 shrink-0 font-medium">Stream Latency</span>
              <span className="font-mono text-[11px] text-zinc-300 shrink-0">&lt; 15 ms</span>
            </div>
          </div>

          {/* Sublabel descriptor */}
          <p className="text-[11px] text-zinc-400 leading-relaxed mb-3 px-0.5">
            {statusConfig.sublabel}
          </p>

          {/* Footer */}
          <div className="pt-2.5 border-t border-white/[0.08] flex items-center justify-between text-[11px] text-zinc-400">
            <span>Command Palette</span>
            <kbd className="px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-zinc-200 font-mono text-[10px]">
              ⌘K / Start
            </kbd>
          </div>
        </div>
      )}
    </div>
  );
}
