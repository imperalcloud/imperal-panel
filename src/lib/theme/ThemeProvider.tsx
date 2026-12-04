'use client';

import { createContext, useCallback, useEffect, useState, type ReactNode } from 'react';
import type { ThemeMode } from './types';

interface ThemeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  /**
   * Palette for canvas / SVG consumers (DChart, DGraph, circular DProgress)
   * that cannot read CSS vars directly. Defaults to CSS var references so
   * the browser resolves them; agencies can also pass literal hex values.
   */
  chartPalette: string[];
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

interface ThemeProviderProps {
  initialMode: ThemeMode;
  chartPalette?: string[];
  children: ReactNode;
}

const DEFAULT_CHART_PALETTE = [
  'var(--imp-chart-series-1)',
  'var(--imp-chart-series-2)',
  'var(--imp-chart-series-3)',
  'var(--imp-chart-series-4)',
  'var(--imp-chart-series-5)',
  'var(--imp-chart-series-6)',
  'var(--imp-chart-series-7)',
  'var(--imp-chart-series-8)',
];

export function ThemeProvider({ initialMode, chartPalette, children }: ThemeProviderProps) {
  const [mode, setModeState] = useState<ThemeMode>(initialMode);

  useEffect(() => {
    if (mode === 'auto') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', mode);
    }
    document.documentElement.setAttribute('data-theme-hydrated', 'true');
  }, [mode]);

  const setMode = useCallback((newMode: ThemeMode) => {
    setModeState(newMode);
    try {
      if (newMode === 'auto') {
        localStorage.removeItem('imp_theme_mode');
        document.cookie = 'imp_theme_mode=; path=/; max-age=0; samesite=lax';
      } else {
        localStorage.setItem('imp_theme_mode', newMode);
        document.cookie = `imp_theme_mode=${newMode}; path=/; max-age=31536000; samesite=lax`;
      }
    } catch {
      /* localStorage / cookie writes may fail in private browsing; not fatal. */
    }
  }, []);

  return (
    <ThemeContext.Provider
      value={{ mode, setMode, chartPalette: chartPalette ?? DEFAULT_CHART_PALETTE }}
    >
      {children}
    </ThemeContext.Provider>
  );
}
