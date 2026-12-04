'use client';

import { Sun, Moon, Laptop } from 'lucide-react';
import type { ComponentType } from 'react';
import { useTheme } from '@/lib/theme/use-theme';
import type { ThemeMode } from '@/lib/theme/types';

interface Option {
  mode: ThemeMode;
  Icon: ComponentType<{ size?: number }>;
  label: string;
}

const OPTIONS: readonly Option[] = [
  { mode: 'light', Icon: Sun,    label: 'Light' },
  { mode: 'auto',  Icon: Laptop, label: 'Auto'  },
  { mode: 'dark',  Icon: Moon,   label: 'Dark'  },
];

/**
 * Three-state theme toggle, light / auto / dark. Writes to
 * localStorage + cookie (imp_theme_mode) via ThemeProvider's setMode so the
 * cookie is honoured on the next SSR request. Render inside a ThemeProvider
 * subtree; calling outside throws.
 */
export function ThemeToggle() {
  const { mode, setMode } = useTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Theme mode"
      className="flex gap-1 p-1 bg-surface-2 rounded-md"
    >
      {OPTIONS.map(({ mode: m, Icon, label }) => {
        const active = mode === m;
        return (
          <button
            key={m}
            role="radio"
            aria-checked={active}
            aria-label={`Set theme: ${label}`}
            onClick={() => setMode(m)}
            className={
              'p-1.5 rounded transition-colors ' +
              (active
                ? 'bg-surface-3 text-text'
                : 'text-text-muted hover:bg-surface-3 hover:text-text')
            }
          >
            <Icon size={14} />
          </button>
        );
      })}
    </div>
  );
}
