/**
 * Tests for `applyAgencyDark`. See apply-agency-theme.test.ts for rationale
 * on why these are not yet executed in CI.
 */
import { describe, it, expect } from 'vitest';
import { applyAgencyDark } from './apply-agency-dark';

describe('applyAgencyDark', () => {
  it('returns empty string when theme is null', () => {
    expect(applyAgencyDark(null)).toBe('');
  });

  it('returns empty string when theme has no colors', () => {
    expect(applyAgencyDark({ density: 'compact' })).toBe('');
  });

  it('generates data-theme=dark scoped rule with dark color values', () => {
    const css = applyAgencyDark({
      colors: { primary: { light: '#003366', dark: '#4a90e2' } },
    });
    expect(css).toContain(':root[data-theme="dark"]');
    expect(css).toContain('--imp-color-primary: #4a90e2');
  });

  it('skips unknown keys and unsafe values', () => {
    const css = applyAgencyDark({
      colors: {
        primary: { light: '#003366', dark: '#4a90e2' },
        evil: { light: '#000000', dark: 'red; @import url(x)' },
      } as never,
    });
    expect(css).toContain('--imp-color-primary: #4a90e2');
    expect(css).not.toContain('--imp-color-evil');
    expect(css).not.toContain('@import');
  });

  it('emits multiple colors in a single block', () => {
    const css = applyAgencyDark({
      colors: {
        primary: { light: '#003366', dark: '#4a90e2' },
        accent: { light: '#ff6600', dark: '#ffaa44' },
      },
    });
    expect(css).toContain('--imp-color-primary: #4a90e2');
    expect(css).toContain('--imp-color-accent: #ffaa44');
    // Single scoped block opens once and closes once.
    expect((css.match(/:root\[data-theme="dark"\]/g) ?? []).length).toBe(1);
  });

  it('returns empty string when all values fail validation', () => {
    const css = applyAgencyDark({
      colors: { primary: { light: '#003366', dark: '</style>' } } as never,
    });
    expect(css).toBe('');
  });
});
