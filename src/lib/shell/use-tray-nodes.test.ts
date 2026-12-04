import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useTrayNodes } from './use-tray-nodes';
import type { TrayContribution } from '@/lib/ui-contributions';

/*
 * WHAT THESE TESTS PROTECT.
 *
 * The tray remembers which items have served, so the wait for an answer is
 * paid once per item instead of once per page load. That memory has to carry
 * the COLOUR the item last served, not merely the fact that it served.
 *
 * Remembering only the fact is what produced the bug these tests exist to
 * keep out: a remembered item paints before any answer exists, its only
 * fallback is the manifest's RESTING colour, and a resting colour is calm by
 * definition. So an empty balance came back GREY on every remembered load and
 * turned red a round-trip later -- the very handover the memory removes,
 * wearing a different hat. First loads looked right; every load after them
 * did not.
 */

const SERVED_KEY = 'imperal:tray:served';

function contribution(over: Partial<TrayContribution> = {}): TrayContribution {
  return {
    appId: 'billing',
    trayId: 'balance',
    icon: 'credits',
    tooltip: 'Credit balance',
    zone: 'status',
    order: 40,
    badgeStyle: 'inline',
    iconColor: 'muted',
    key: 'billing:balance',
    ...over,
  } as TrayContribution;
}

/** The gateway's real shape: a positional array, `ui` per call. */
function respond(ui: unknown) {
  return {
    ok: true,
    json: async () => [{ ui, status: 'ok', error: null }],
  } as unknown as Response;
}

beforeEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('useTrayNodes — the served memory', () => {
  it('remembers the colour the handler served, not just that it served', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      respond({
        type: 'TrayResponse',
        props: {
          badge: { type: 'Badge', props: { value: '1.2K', color: 'red' } },
          icon_color: 'danger',
        },
      }),
    );

    const { result } = renderHook(() => useTrayNodes([contribution()]));

    await waitFor(() => expect(result.current.state['billing:balance']).toBe('ready'));
    expect(result.current.nodes['billing:balance'].iconColor).toBe('danger');

    // The point: the NEXT page load can paint red before asking anyone.
    expect(result.current.served.get('billing:balance')).toBe('danger');
    expect(JSON.parse(window.localStorage.getItem(SERVED_KEY)!)).toEqual([
      ['billing:balance', 'danger'],
    ]);
  });

  it('reads the old bare-key memory without losing it', async () => {
    // Written by the previous version of this memory. An upgrade must not
    // cost anyone their remembered items; they simply offer no colour.
    window.localStorage.setItem(SERVED_KEY, JSON.stringify(['billing:balance']));
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise(() => {}));

    const { result } = renderHook(() => useTrayNodes([contribution()]));

    expect(result.current.served.has('billing:balance')).toBe(true);
    expect(result.current.served.get('billing:balance')).toBeNull();
  });

  it('forgets an item that stops serving, colour and all', async () => {
    window.localStorage.setItem(
      SERVED_KEY, JSON.stringify([['billing:balance', 'danger']]),
    );
    // The gateway answers 200 with no ui when the handler is gone.
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [{ ui: null, status: 'error', error: 'not found' }],
    } as unknown as Response);

    const { result } = renderHook(() => useTrayNodes([contribution()]));

    await waitFor(() => expect(result.current.state['billing:balance']).toBe('failed'));
    expect(result.current.served.has('billing:balance')).toBe(false);
    expect(JSON.parse(window.localStorage.getItem(SERVED_KEY)!)).toEqual([]);
  });

  it('records no colour when the handler expresses none', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      respond({ type: 'Badge', props: { value: '7', color: 'green' } }),
    );

    const { result } = renderHook(() => useTrayNodes([contribution({
      appId: 'automations', trayId: 'active', key: 'automations:active',
    })]));

    await waitFor(() => expect(result.current.state['automations:active']).toBe('ready'));
    // A bare Badge has nowhere to put a colour: the declaration stays in force.
    expect(result.current.served.get('automations:active')).toBeNull();
  });
});
