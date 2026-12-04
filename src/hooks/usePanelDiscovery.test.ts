import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { usePanelDiscovery } from './usePanelDiscovery';

// Batch discovery does ONE POST to /api/extensions/<id>/batch and reads the
// results array in slot order [left?, right?, center?]. A configured slot whose
// result has no `ui` (panel removed/renamed in code but still in unified_config)
// must be flagged in `missing` so the host can avoid a perpetual spinner.
function mockBatch(results: any[]) {
  global.fetch = vi.fn(async () => ({ ok: true, json: async () => results })) as any;
}

const cfg = (panels: any) => ({ chat_position: 'center', panels }) as any;

beforeEach(() => { vi.restoreAllMocks(); });

describe('usePanelDiscovery missing-slot guard', () => {
  it('flags a configured slot whose panel returns no ui (orphan slot)', async () => {
    // left = removed panel (no ui), right = live panel (ui present)
    mockBatch([{}, { ui: { type: 'Stack' } }]);
    const { result } = renderHook(() =>
      usePanelDiscovery('wp-site-connector', cfg({
        left: { panel_id: 'dashboard' }, right: { panel_id: 'secrets' },
      })));
    await waitFor(() => expect(result.current.discovering).toBe(false));
    expect(result.current.missing.left).toBe(true);
    expect(result.current.leftPanel).toBeNull();
    expect(result.current.rightPanel).not.toBeNull();
    expect(result.current.missing.right).toBeFalsy();
  });

  it('does not flag a slot whose panel returns ui', async () => {
    mockBatch([{ ui: { type: 'Stack' } }]);
    const { result } = renderHook(() =>
      usePanelDiscovery('x', cfg({ left: { panel_id: 'present' } })));
    await waitFor(() => expect(result.current.discovering).toBe(false));
    expect(result.current.missing.left).toBeFalsy();
    expect(result.current.leftPanel).not.toBeNull();
  });
});

// A panel render takes seconds, so answers do not come back in the order the
// requests went out. The slot must show the answer to its NEWEST request.
const page = (id: string) => ({ ui: { type: 'Stack', props: { id } } });
const shown = (node: any) => node?.props?.id;

describe('a late answer never replaces a newer one', () => {
  it('the first load arriving after a click leaves the opened page in place', async () => {
    let releaseBatch: () => void = () => {};
    global.fetch = vi.fn((url: string) => {
      if (String(url).endsWith('/batch')) {
        return new Promise(resolve => {
          releaseBatch = () => resolve({ ok: true, json: async () => [page('sidebar'), page('main-page')] });
        });
      }
      return Promise.resolve({ ok: true, json: async () => page('opened') });
    }) as any;
    const { result } = renderHook(() =>
      usePanelDiscovery('late-first-load', cfg({
        left: { panel_id: 'sidebar' }, center: { panel_id: 'tools', center_overlay: true },
      })));

    await act(async () => {
      await result.current.handlePanelAction({ action: 'call', function: '__panel__tools', params: { section: 'llm' } });
    });
    expect(shown(result.current.centerOverlay)).toBe('opened');

    await act(async () => { releaseBatch(); });
    await waitFor(() => expect(result.current.discovering).toBe(false));
    expect(shown(result.current.centerOverlay)).toBe('opened');      // was 'main-page'
  });

  it('a first load nobody overtook is drawn as before', async () => {
    mockBatch([page('sidebar'), page('main-page')]);
    const { result } = renderHook(() =>
      usePanelDiscovery('plain-first-load', cfg({
        left: { panel_id: 'sidebar' }, center: { panel_id: 'tools', center_overlay: true },
      })));
    await waitFor(() => expect(result.current.discovering).toBe(false));
    expect(shown(result.current.leftPanel)).toBe('sidebar');
    expect(shown(result.current.centerOverlay)).toBe('main-page');
  });

  it('of two clicks the slower, earlier answer is dropped', async () => {
    const waiting: Array<() => void> = [];
    global.fetch = vi.fn((url: string, init: any) => {
      if (String(url).endsWith('/batch')) return Promise.resolve({ ok: true, json: async () => [page('main-page')] });
      const body = JSON.parse(init.body);
      const id = String(body.params.section);
      if (id === 'slow') {
        return new Promise(resolve => { waiting.push(() => resolve({ ok: true, json: async () => page('slow') })); });
      }
      return Promise.resolve({ ok: true, json: async () => page(id) });
    }) as any;
    const { result } = renderHook(() =>
      usePanelDiscovery('two-clicks', cfg({ center: { panel_id: 'tools', center_overlay: true } })));
    await waitFor(() => expect(result.current.discovering).toBe(false));

    let first: Promise<void> = Promise.resolve();
    await act(async () => {
      first = result.current.handlePanelAction({ action: 'call', function: '__panel__tools', params: { section: 'slow' } });
      await result.current.handlePanelAction({ action: 'call', function: '__panel__tools', params: { section: 'fast' } });
    });
    expect(shown(result.current.centerOverlay)).toBe('fast');

    await act(async () => { waiting.forEach(go => go()); await first; });
    expect(shown(result.current.centerOverlay)).toBe('fast');        // was 'slow'
  });
});
