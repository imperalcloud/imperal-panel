/**
 * Tests for `applyAgencyTheme`.
 *
 */
import { describe, it, expect } from 'vitest';
import { applyAgencyTheme } from './apply-agency-theme';

describe('applyAgencyTheme', () => {
  it('returns empty object when theme is null', () => {
    expect(applyAgencyTheme(null)).toEqual({});
  });

  it('returns empty object when theme is undefined', () => {
    expect(applyAgencyTheme(undefined)).toEqual({});
  });

  it('maps primary color to CSS var (light value)', () => {
    const css = applyAgencyTheme({
      colors: { primary: { light: '#003366', dark: '#4a90e2' } },
    });
    expect(css['--imp-color-primary' as keyof typeof css]).toBe('#003366');
  });

  it('rejects unknown color keys (whitelist enforcement)', () => {
    const css = applyAgencyTheme({
      colors: { 'evil-inject': { light: '#003366', dark: '#4a90e2' } } as never,
    });
    expect(css['--imp-color-evil-inject' as keyof typeof css]).toBeUndefined();
  });

  it('rejects unsafe CSS values', () => {
    const css = applyAgencyTheme({
      colors: {
        primary: {
          light: 'red; background: url(attacker)',
          dark: '#4a90e2',
        } as never,
      },
    });
    expect(css['--imp-color-primary' as keyof typeof css]).toBeUndefined();
  });

  it('rejects values containing angle brackets or semicolons', () => {
    const css = applyAgencyTheme({
      colors: { primary: { light: '#003366</style>', dark: '#4a90e2' } } as never,
    });
    expect(css['--imp-color-primary' as keyof typeof css]).toBeUndefined();
  });

  it('maps density to factor', () => {
    const css = applyAgencyTheme({ density: 'compact' });
    expect(css['--imp-density-factor' as keyof typeof css]).toBe('0.85');
  });

  it('maps radius to scale', () => {
    const css = applyAgencyTheme({ radius: 'sharp' });
    expect(css['--imp-radius-scale' as keyof typeof css]).toBe('0');
  });

  it('ignores unknown density enum values', () => {
    const css = applyAgencyTheme({ density: 'huge' as never });
    expect(css['--imp-density-factor' as keyof typeof css]).toBeUndefined();
  });

  it('ignores unknown radius enum values', () => {
    const css = applyAgencyTheme({ radius: 'spiky' as never });
    expect(css['--imp-radius-scale' as keyof typeof css]).toBeUndefined();
  });

  it('combines colors + density + radius', () => {
    const css = applyAgencyTheme({
      colors: { primary: { light: '#003366', dark: '#4a90e2' } },
      density: 'spacious',
      radius: 'rounded',
    });
    expect(css).toMatchObject({
      '--imp-color-primary': '#003366',
      '--imp-density-factor': '1.15',
      '--imp-radius-scale': '1.5',
    });
  });

  it('accepts rgb() and oklch() color formats', () => {
    const css = applyAgencyTheme({
      colors: {
        primary: { light: 'rgb(0, 51, 102)', dark: 'oklch(60% 0.15 250)' },
      },
    });
    expect(css['--imp-color-primary' as keyof typeof css]).toBe('rgb(0, 51, 102)');
  });
});
