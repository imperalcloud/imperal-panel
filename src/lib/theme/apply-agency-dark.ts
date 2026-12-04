import { type AgencyTheme, ALLOWED_COLOR_KEYS, isSafeCssValue } from './types';

/**
 * Builds a CSS text block that overrides `--imp-color-*` vars under
 * `:root[data-theme="dark"]`, sourced from the agency theme `{light, dark}`
 * pair (dark leg).
 *
 * Values are regex-validated via `isSafeCssValue` and keys are restricted to
 * `ALLOWED_COLOR_KEYS`. The returned string is safe to render as
 * `<style>{text}</style>`: React treats a single string child of `<style>`
 * as text content without needing `dangerouslySetInnerHTML`.
 */
export function applyAgencyDark(theme: AgencyTheme | null | undefined): string {
  if (!theme?.colors) return '';

  const decls: string[] = [];
  for (const [key, pair] of Object.entries(theme.colors)) {
    if (!ALLOWED_COLOR_KEYS.has(key)) continue;
    if (!pair || typeof pair !== 'object') continue;
    if (!isSafeCssValue(pair.dark)) continue;
    decls.push(`  --imp-color-${key}: ${pair.dark};`);
  }

  if (decls.length === 0) return '';
  return `:root[data-theme="dark"] {\n${decls.join('\n')}\n}\n`;
}
