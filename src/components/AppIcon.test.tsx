import { render, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Drive a controllable svg-loader store so we exercise the real
// useSyncExternalStore subscription path AppIcon now relies on.
let current: string | 'missing' | null = null;
const listeners = new Set<() => void>();
function publish(v: string | 'missing') { current = v; listeners.forEach((cb) => cb()); }
const loadSvg = vi.fn();
vi.mock('@/lib/svg-loader', () => ({
  getCachedSvg: () => current,
  subscribeSvg: (_id: string, cb: () => void) => { listeners.add(cb); return () => listeners.delete(cb); },
  loadSvg: (...a: unknown[]) => loadSvg(...a),
}));

import AppIcon from './AppIcon';

describe('AppIcon', () => {
  beforeEach(() => { current = null; listeners.clear(); loadSvg.mockReset(); });

  it('renders the icon once the loader publishes it (cold → loaded)', async () => {
    const { container } = render(<AppIcon appId="mail" displayName="Mail" />);
    expect(loadSvg).toHaveBeenCalledWith('mail');      // cold → kicked the load
    expect(container.querySelector('svg')).toBeNull();  // empty until it resolves
    act(() => publish('<svg data-tid="real"></svg>'));
    await waitFor(() => expect(container.querySelector('svg[data-tid="real"]')).toBeTruthy());
  });

  it('renders a neutral box (NO monogram) when the icon resolves missing', async () => {
    const { container } = render(<AppIcon appId="x" displayName="Xterm" />);
    act(() => publish('missing'));
    await waitFor(() => expect(container.textContent).toBe(''));
  });

  it('reflects a warm cache synchronously (no empty flash, no load kicked)', () => {
    current = '<svg data-tid="warm"></svg>';
    const { container } = render(<AppIcon appId="a" className="w-7 h-7 rounded-lg" />);
    expect(container.querySelector('svg[data-tid="warm"]')).toBeTruthy();
    expect(container.querySelector('.w-7')).toBeTruthy();
    expect(loadSvg).not.toHaveBeenCalled();
  });
});
