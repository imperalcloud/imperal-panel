/**
 * Tests for ThemeProvider + useTheme. Not yet executed, vitest and
 * @testing-library/react are not devDeps per spec criterion 'zero new
 * packages' in PR-1. Runs as soon as the test runner is wired.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ThemeProvider } from './ThemeProvider';
import { useTheme } from './use-theme';

function Consumer() {
  const { mode, setMode } = useTheme();
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <button onClick={() => setMode('light')}>Light</button>
      <button onClick={() => setMode('dark')}>Dark</button>
      <button onClick={() => setMode('auto')}>Auto</button>
    </div>
  );
}

describe('ThemeProvider + useTheme', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('defaults to initialMode', () => {
    render(<ThemeProvider initialMode="auto"><Consumer /></ThemeProvider>);
    expect(screen.getByTestId('mode')).toHaveTextContent('auto');
  });

  it('setMode updates data-theme on <html>', () => {
    render(<ThemeProvider initialMode="auto"><Consumer /></ThemeProvider>);
    fireEvent.click(screen.getByText('Dark'));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('setMode persists to localStorage', () => {
    render(<ThemeProvider initialMode="auto"><Consumer /></ThemeProvider>);
    fireEvent.click(screen.getByText('Light'));
    expect(localStorage.getItem('imp_theme_mode')).toBe('light');
  });

  it('auto mode clears data-theme attribute and localStorage entry', () => {
    document.documentElement.setAttribute('data-theme', 'dark');
    render(<ThemeProvider initialMode="dark"><Consumer /></ThemeProvider>);
    fireEvent.click(screen.getByText('Auto'));
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(localStorage.getItem('imp_theme_mode')).toBeNull();
  });

  it('useTheme throws outside ThemeProvider', () => {
    expect(() => render(<Consumer />)).toThrow(/ThemeProvider/);
  });
});
