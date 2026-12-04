import type { CSSProperties } from 'react';
import {
  type AgencyTheme,
  DENSITY_FACTOR,
  RADIUS_SCALE,
  ALLOWED_COLOR_KEYS,
  isSafeCssValue,
} from './types';

/**
 * Pure function: AgencyTheme → CSSProperties for inline application on the
 * wrapping element.
 *
 * Emits `--imp-color-*` vars as light-mode values. Dark-mode per-agency
 * overrides are handled in Task 4 (ThemeProvider) via a mode-aware render
 * inline style has higher specificity than `:root[data-theme="dark"]` cascade,
 * so light + dark cannot coexist on the same element.
 *
 * Defensive: whitelists key names and regex-validates each CSS value. Auth GW
 * already validates via Pydantic, but the double-check guards against schema
 * drift and direct DB tampering.
 */
export function applyAgencyTheme(theme: AgencyTheme | null | undefined): CSSProperties {
  if (!theme) return {};
  const css: Record<string, string> = {};

  if (theme.colors) {
    for (const [key, pair] of Object.entries(theme.colors)) {
      if (!ALLOWED_COLOR_KEYS.has(key)) continue;
      if (!pair || typeof pair !== 'object') continue;
      if (!isSafeCssValue(pair.light) || !isSafeCssValue(pair.dark)) continue;
      css[`--imp-color-${key}`] = pair.light;
    }
  }

  if (theme.density && theme.density in DENSITY_FACTOR) {
    css['--imp-density-factor'] = String(DENSITY_FACTOR[theme.density]);
  }

  if (theme.radius && theme.radius in RADIUS_SCALE) {
    css['--imp-radius-scale'] = String(RADIUS_SCALE[theme.radius]);
  }

  return css as CSSProperties;
}
