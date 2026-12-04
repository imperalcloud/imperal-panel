/**
 * Design token theming, shared types.
 *
 * Mirrors Auth GW `app/models/agency_theme.py` Pydantic models; field names
 * and enum values must match (TS `'compact' | 'default' | 'spacious'` ↔
 * Python `Literal[...]`). Whitelist of color keys must equal Auth GW
 * `_ALLOWED_COLOR_KEYS`.
 *
 * Spec: design tokens specification
 */

export type ThemeMode = 'dark' | 'light' | 'auto';

export interface ColorPair {
  light: string;
  dark: string;
}

export interface AgencyTheme {
  colors?: Record<string, ColorPair>;
  density?: 'compact' | 'default' | 'spacious';
  radius?: 'sharp' | 'default' | 'rounded';
}

export const DENSITY_FACTOR = {
  compact: 0.85,
  default: 1,
  spacious: 1.15,
} as const;

export const RADIUS_SCALE = {
  sharp: 0,
  default: 1,
  rounded: 1.5,
} as const;

/**
 * Whitelist of allowed color-key names. Keep in sync with Auth GW
 * `_ALLOWED_COLOR_KEYS` in `app/models/agency_theme.py`.
 */
export const ALLOWED_COLOR_KEYS: ReadonlySet<string> = new Set([
  'primary', 'primary-hover', 'accent',
  'success', 'warning', 'danger', 'info',
  'surface-0', 'surface-1', 'surface-2', 'surface-3',
  'text', 'text-muted', 'text-subtle', 'text-on-primary',
  'border-subtle', 'border', 'border-strong', 'focus-ring',
  'chart-series-1', 'chart-series-2', 'chart-series-3', 'chart-series-4',
  'chart-series-5', 'chart-series-6', 'chart-series-7', 'chart-series-8',
]);

/**
 * Sanitiser for CSS values passed from Auth GW. Values are already
 * Pydantic-validated upstream; this is a defence-in-depth double-check at
 * the render boundary against schema drift or direct DB tampering.
 *
 * Accepts: `#rrggbb` | `rgb(r, g, b)` | `oklch(L C H)`.
 * Rejects anything containing characters that could escape the
 * `background-color: <value>;` context.
 */
export function isSafeCssValue(v: string): boolean {
  if (typeof v !== 'string' || v.length === 0 || v.length > 64) return false;
  return /^(#[0-9a-fA-F]{6}|rgb\(\s*\d+(\.\d+)?\s*,?\s*\d+(\.\d+)?\s*,?\s*\d+(\.\d+)?\s*\)|oklch\(\s*[\d.%]+\s+[\d.]+\s+\d+(\.\d+)?\s*\))$/.test(v);
}
