'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { activeWorkspace, visibleWorkspaces, type WorkspaceEntry } from './workspaces';

interface RowProps {
  w: WorkspaceEntry;
  active: boolean;
  compact?: boolean;
  onNavigate?: () => void;
}

function WorkspaceRow({ w, active, compact = false, onNavigate }: RowProps) {
  const icon = (
    <svg className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
      <path strokeLinecap="round" strokeLinejoin="round" d={w.icon} />
    </svg>
  );

  if (w.status === 'soon') {
    return (
      <div
        className={`flex cursor-not-allowed items-center gap-3 px-3.5 ${compact ? 'py-2' : 'py-2.5'} opacity-45`}
        style={{ color: 'var(--imp-color-text-muted, #9ca3af)' }}
        title={`${w.label} is coming soon`}
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="text-xs font-medium">{w.label}</span>
            <span
              className="rounded-full border px-1.5 py-px text-[9px] uppercase tracking-wider"
              style={{
                borderColor: 'var(--imp-color-border-subtle, rgba(255,255,255,0.1))',
                backgroundColor: 'var(--imp-color-surface-2, rgba(255,255,255,0.04))',
              }}
            >
              soon
            </span>
          </span>
          {!compact && (
            <span className="mt-0.5 block truncate text-[11px]" style={{ color: 'var(--imp-color-text-subtle, #6b7280)' }}>
              {w.blurb}
            </span>
          )}
        </span>
      </div>
    );
  }

  return (
    <Link
      href={w.href}
      role="menuitem"
      onClick={onNavigate}
      className={`group flex items-center gap-3 px-3.5 ${compact ? 'py-2' : 'py-2.5'} rounded-lg mx-1 transition-all ${
        active ? 'font-medium' : 'hover:bg-surface-3/60'
      }`}
      style={{
        backgroundColor: active ? 'var(--imp-color-surface-3, rgba(255,255,255,0.08))' : 'transparent',
        color: active ? 'var(--imp-color-text, #ffffff)' : 'var(--imp-color-text-muted, #9ca3af)',
      }}
    >
      <div style={{ color: active ? 'var(--imp-color-primary, #3b82f6)' : 'var(--imp-color-text-muted, #9ca3af)' }}>
        {icon}
      </div>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="block text-xs font-medium" style={{ color: active ? 'var(--imp-color-text, #ffffff)' : 'inherit' }}>
            {w.label}
          </span>
          {active && (
            <span
              className="rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--imp-color-primary, #3b82f6) 20%, transparent)',
                color: 'var(--imp-color-primary, #3b82f6)',
              }}
            >
              active
            </span>
          )}
        </span>
        {!compact && (
          <span className="mt-0.5 block truncate text-[11px]" style={{ color: 'var(--imp-color-text-subtle, #71717a)' }}>
            {w.blurb}
          </span>
        )}
      </span>
      {active && (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{
            backgroundColor: 'var(--imp-color-primary, #3b82f6)',
            boxShadow: '0 0 8px var(--imp-color-primary, #3b82f6)',
          }}
        />
      )}
    </Link>
  );
}

interface Props {
  isAdmin: boolean;
  inline?: boolean;
  onNavigate?: () => void;
}

export default function WorkspaceSwitcher({ isAdmin, inline = false, onNavigate }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  const items = visibleWorkspaces(isAdmin);
  const current = activeWorkspace(pathname);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  if (inline) {
    return (
      <div className="py-1">
        <p
          className="px-4 pb-1 text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--imp-color-text-muted, #9ca3af)' }}
        >
          Workspaces
        </p>
        {items.map((w) => (
          <WorkspaceRow key={w.id} w={w} active={current?.id === w.id} onNavigate={onNavigate} compact />
        ))}
      </div>
    );
  }

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="group flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        style={{
          backgroundColor: current || open ? 'var(--imp-color-surface-2, #18181b)' : 'var(--imp-color-surface-1, #121214)',
          color: current || open ? 'var(--imp-color-text, #f4f4f5)' : 'var(--imp-color-text-muted, #9ca3af)',
          border: '1px solid var(--imp-color-border-subtle, rgba(255,255,255,0.08))',
          boxShadow: open ? 'var(--imp-shadow-md, 0 4px 6px -1px rgba(0,0,0,0.1))' : 'none',
        }}
      >
        <span
          className="flex h-5 w-5 items-center justify-center rounded-lg transition-colors group-hover:scale-105"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--imp-color-primary, #3b82f6) 16%, transparent)',
            color: 'var(--imp-color-primary, #3b82f6)',
          }}
        >
          <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"
            />
          </svg>
        </span>
        <span className="font-semibold text-[11px] tracking-wide uppercase opacity-75" style={{ color: 'var(--imp-color-text-subtle, #71717a)' }}>
          Workspaces:
        </span>
        <span className="font-semibold text-xs tracking-tight" style={{ color: 'var(--imp-color-text, #f4f4f5)' }}>
          {current ? current.label : 'Select Room'}
        </span>
        <svg
          className={`h-3 w-3 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          style={{ color: 'var(--imp-color-text-muted, #9ca3af)' }}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.5}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute left-0 top-full z-[120] mt-1.5 w-72 overflow-hidden rounded-2xl border shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150"
          style={{
            backgroundColor: 'var(--imp-color-surface-2, rgba(24, 24, 27, 0.95))',
            borderColor: 'var(--imp-color-border, rgba(255,255,255,0.12))',
            boxShadow: '0 24px 32px -8px rgba(0, 0, 0, 0.6), 0 8px 16px -4px rgba(0, 0, 0, 0.4)',
          }}
        >
          <div
            className="flex items-center justify-between border-b px-4 py-2.5"
            style={{
              borderColor: 'var(--imp-color-border-subtle, rgba(255,255,255,0.08))',
              backgroundColor: 'var(--imp-color-surface-1, rgba(18, 18, 20, 0.7))',
            }}
          >
            <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--imp-color-text-muted, #9ca3af)' }}>
              Select Workspace
            </span>
            <span className="text-[10px] font-medium" style={{ color: 'var(--imp-color-text-subtle, #71717a)' }}>
              ICNLI Cloud OS
            </span>
          </div>
          <div className="p-1">
            {items.map((w) => (
              <WorkspaceRow
                key={w.id}
                w={w}
                active={current?.id === w.id}
                onNavigate={() => {
                  setOpen(false);
                  onNavigate?.();
                }}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
