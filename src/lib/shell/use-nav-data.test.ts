import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useNavData } from './use-nav-data';

/*
 * WHAT THIS TEST PROTECTS: the tray must not show TWO different icons per load.
 *
 * `publishedBy` withdraws a platform built-in only once the owning extension
 * is known to serve that slot. The contribution list used to start EMPTY on
 * every load -- the nav cache stores extensions through `normalizeExtension`,
 * which keeps four fields and DROPS `ui`, and the tray declaration lives in
 * `ui`. So the first render could not know billing owned the balance: it drew
 * the platform's hard-coded counter, that counter fetched and painted the
 * FULL number, and then the network reply swapped it for the extension's
 * item. Reported verbatim as "first the old look with the full figure, then
 * suddenly the new one".
 *
 * The surfaces are cached separately so a returning load knows the owner
 * BEFORE any request resolves.
 */

const SURFACES_KEY = 'imperal:nav:surfaces:v1';

const EXTENSIONS_PAYLOAD = {
  extensions: [
    {
      app_id: 'billing',
      name: 'Billing',
      system: true,
      category: 'platform',
      has_access: true,
      enabled: true,
      ui: {
        tray: [
          {
            tray_id: 'balance',
            icon: 'credits',
            tooltip: 'Credit balance',
            zone: 'status',
            order: 40,
            badge_style: 'inline',
            icon_color: 'success',
          },
        ],
      },
    },
  ],
};

/** Every endpoint the hook calls; only extensions carries anything here. */
function mockEndpoints() {
  vi.spyOn(globalThis, 'fetch').mockImplementation((input: any) => {
    const url = String(input);
    const body = url.includes('/api/me/extensions')
      ? EXTENSIONS_PAYLOAD
      : url.includes('/api/me/attributes')
        ? { attributes: {} }
        : url.includes('/api/automations/count')
          ? { count: 0 }
          : {};
    return Promise.resolve({ ok: true, json: async () => body } as Response);
  });
}

beforeEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('useNavData — the surfaces cache', () => {
  it('a FIRST load has to wait for the network (nothing cached yet)', async () => {
    mockEndpoints();
    const { result } = renderHook(() => useNavData());

    expect(result.current.trayContributions).toHaveLength(0);
    await waitFor(() => expect(result.current.trayContributions).toHaveLength(1));
    expect(result.current.trayContributions[0].appId).toBe('billing');
  });

  it('persists the contributions so the next load can use them', async () => {
    mockEndpoints();
    const { result } = renderHook(() => useNavData());
    await waitFor(() => expect(result.current.trayContributions).toHaveLength(1));

    const stored = JSON.parse(window.localStorage.getItem(SURFACES_KEY) || 'null');
    expect(stored?.tray?.[0]).toMatchObject({ appId: 'billing', trayId: 'balance' });
  });

  it('a RETURNING load knows the owner before any request resolves', async () => {
    /* The whole point: no built-in is drawn, so no second icon replaces it. */
    window.localStorage.setItem(
      SURFACES_KEY,
      JSON.stringify({
        tray: [
          {
            appId: 'billing',
            trayId: 'balance',
            icon: 'credits',
            tooltip: 'Credit balance',
            zone: 'status',
            order: 40,
            badgeStyle: 'inline',
            iconColor: 'success',
            key: 'billing:balance',
          },
        ],
        menu: [],
      }),
    );

    /* A network that NEVER answers -- anything present now came from cache. */
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(() => {}) as any);

    const { result } = renderHook(() => useNavData());
    await waitFor(() => expect(result.current.trayContributions).toHaveLength(1));
    expect(result.current.trayContributions[0].appId).toBe('billing');
  });

  it('a corrupt cache is ignored rather than thrown', async () => {
    window.localStorage.setItem(SURFACES_KEY, '{not json');
    mockEndpoints();
    const { result } = renderHook(() => useNavData());
    await waitFor(() => expect(result.current.trayContributions).toHaveLength(1));
  });
});
