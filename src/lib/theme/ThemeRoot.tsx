import type { ReactNode } from 'react';
import type { AgencyTheme } from './types';
import { applyAgencyTheme } from './apply-agency-theme';
import { applyAgencyDark } from './apply-agency-dark';

interface ThemeRootProps {
  agency: { theme: AgencyTheme | null } | null;
  children: ReactNode;
}

/**
 * ThemeRoot (Server Component).
 *
 *  - Spreads agency light-mode values as a React `style` prop on a wrapper
 *    `<div>`; React auto-sanitises `style` values so no
 *    `dangerouslySetInnerHTML` is needed.
 *  - Emits a tiny scoped `<style>` block for `:root[data-theme="dark"]`
 *    per-agency overrides. Values are pre-validated by whitelist (26 keys)
 *    + regex (`isSafeCssValue`) in Task 2 helpers, so a single string
 *    child is safe.
 *
 * Wrapping a `<div>` (not `<html>`) avoids React hydration warnings for
 * runtime mutations to the top-level document element.
 */
export function ThemeRoot({ agency, children }: ThemeRootProps) {
  const lightVars = applyAgencyTheme(agency?.theme ?? null);
  const darkBlock = applyAgencyDark(agency?.theme ?? null);

  return (
    <>
      {darkBlock && <style>{darkBlock}</style>}
      <div style={lightVars}>{children}</div>
    </>
  );
}
