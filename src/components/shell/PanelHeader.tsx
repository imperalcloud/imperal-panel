'use client';

import React from 'react';
import { PanelLeftClose, PanelRightClose, type LucideIcon } from 'lucide-react';

interface PanelHeaderProps {
  title: string;
  iconName: string;
  side: 'left' | 'right';
  collapsed: boolean;
  onToggle: () => void;
  /** When false, render a static header (no collapse button), used by the
   *  center panel, which is the main content and cannot collapse. */
  collapsible?: boolean;
}

// Extensions declare icons in either PascalCase ("BarChart3", "Mail") or
// kebab/snake/lower ("file-text", "shield"). lucide-react exports PascalCase
// only, so normalize before the namespace lookup: "file-text" → "FileText".
function toPascalCase(name: string): string {
  return name
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
}

// Dynamically resolve any Lucide icon by name at runtime
function LucideIconByName({ name, size = 16 }: { name: string; size?: number }) {
  // We import all of lucide-react as a namespace at runtime to pick by string name
  const [Icon, setIcon] = React.useState<LucideIcon | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    import('lucide-react').then((mod) => {
      if (cancelled) return;
      const ns = mod as Record<string, unknown>;
      // Try the raw name first (already-correct PascalCase), then the
      // normalized name (handles kebab/snake/lowercase config values).
      const found = (ns[name] ?? ns[toPascalCase(name)]) as LucideIcon | undefined;
      setIcon(() => found ?? null);
    });
    return () => { cancelled = true; };
  }, [name]);

  if (!Icon) return <span className="w-4 h-4 block" />;
  return <Icon size={size} />;
}

export function PanelHeader({ title, iconName, side, collapsed, onToggle, collapsible = true }: PanelHeaderProps) {
  const CollapseIcon = side === 'left' ? PanelLeftClose : PanelRightClose;

  if (collapsed) {
    // Icon-strip mode: vertical icon, clickable to expand
    return (
      <div
        className="flex flex-col items-center justify-start pt-3 pb-2 h-full cursor-pointer text-gray-400 hover:text-body transition-colors"
        onClick={onToggle}
        title={`Expand ${title}`}
      >
        <LucideIconByName name={iconName} size={16} />
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between h-10 px-3 border-b border-gray-800/30 bg-gray-900/30 shrink-0">
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-gray-400 shrink-0">
          <LucideIconByName name={iconName} size={14} />
        </span>
        <span className="text-xs uppercase tracking-wide text-gray-400 truncate">
          {title}
        </span>
      </div>

      {collapsible && (
        <button
          onClick={onToggle}
          className="shrink-0 p-1 rounded text-gray-500 hover:text-gray-300 hover:bg-gray-800/50 transition-colors"
          title={`Collapse ${title}`}
        >
          <CollapseIcon size={14} />
        </button>
      )}
    </div>
  );
}
