import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import AgentsRoom from './AgentsRoom';
import { readRoom, caption, isRecent } from './types';
import { arrange, freeSlot, readDoc, CARD_W } from './boards';

vi.mock('@/lib/use-events', () => ({ useEvent: () => {} }));

const NOW = Math.floor(Date.now() / 1000);
const node = (id: string, over: Record<string, unknown> = {}) => ({
  id, kind: 'session', surface: 'Webbee terminal', name: 'Webbee', title: '', state: 'idle', task: '',
  done: 0, all: 0, need: '', needs: 0, error: '', project: '', moved_at: NOW - 60, ...over,
});
const ROOM = {
  ok: true, building: false, age_s: 5, fresh: true,
  nodes: [
    node('term', { state: 'work', task: 'Grid of messages', done: 3, all: 7, online: true, mode: 'autopilot', label: 'grid tab' }),
    node('mcp', { surface: 'external agent (mcp)', name: 'Agent (imperal-mcp)', task: 'Check the commit' }),
    node('panel', { surface: 'web-panel', state: 'wait', task: 'Answer the client', need: 'your yes to send', needs: 1 }),
    node('old', { moved_at: NOW - 3 * 86400, task: 'old one' }),
  ],
  links: [
    { id: 'a'.repeat(16), from: 'term', to: 'mcp', about: 'the commit', expects: 'check', at: NOW - 30 },
    { id: 'b'.repeat(16), from: 'term', to: 'gone', about: 'x', expects: 'answer', at: NOW },
    { id: 'c'.repeat(16), from: 'term', to: 'mcp', about: 'second question', expects: 'answer', at: NOW - 40 },
  ],
  counts: { work: 1, wait: 1, fail: 0, idle: 2 },
  first: ['panel', 'gone'],
};
const BOARDS = {
  ok: true, version: 3,
  boards: [{ id: 'dev', name: 'Development', goal: 'ship the room', color: 'blue',
    agents: { term: { x: 40, y: 56 }, mcp: { x: 320, y: 56 } },
    pairs: [{ id: 'p1', a: 'term', b: 'mcp', name: 'Panel + backend', goal: 'Agents room' }] }],
  names: { term: 'Webbee · dev' },
};

const acted: Array<Record<string, unknown>> = [];
function stubFetch(saved: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
    if (String(url).endsWith('/act')) {
      acted.push(JSON.parse(init?.body || '{}'));
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
    if (String(url).endsWith('/boards')) {
      if (init?.method === 'PUT') {
        saved.push(JSON.parse(init.body || '{}'));
        return { ok: true, status: 200, json: async () => ({ ok: true, version: 4 }) };
      }
      return { ok: true, status: 200, json: async () => BOARDS };
    }
    return { ok: true, status: 200, json: async () => ROOM };
  }));
}

describe('the room reads what the doors answer', () => {
  it('reads agents and drops a line with a missing end', () => {
    const room = readRoom(ROOM)!;
    expect(room.links.map((l) => l.id)).toEqual(['a'.repeat(16), 'c'.repeat(16)]);
    expect(room.first).toEqual(['panel']);
    expect(caption(room.nodes[0])).toBe('grid tab');
    expect(room.nodes.filter(isRecent).map((n) => n.id)).not.toContain('old');
    expect(readRoom({ detail: 'nope' })).toBeNull();
  });

  it('reads boards and finds a free place for one more agent', () => {
    const doc = readDoc(BOARDS);
    expect(doc.boards[0].pairs[0].name).toBe('Panel + backend');
    expect(doc.names.term).toBe('Webbee · dev');
    expect(readDoc(null)).toEqual({ boards: [], names: {} });
    const taken = arrange(['a', 'b']);
    const free = freeSlot(taken);
    expect(Object.values(taken).some((p) => Math.abs(p.x - free.x) < CARD_W && p.y === free.y)).toBe(false);
  });
});

describe('the agents room', () => {
  beforeEach(() => vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} unobserve() {} }));
  afterEach(() => vi.unstubAllGlobals());

  it('opens a board with its pair, its names and a click that selects', async () => {
    const saved: unknown[] = [];
    stubFetch(saved);
    render(<AgentsRoom />);
    await waitFor(() => expect(screen.getByText('Development')).toBeTruthy());
    fireEvent.click(screen.getByText('Development'));
    await waitFor(() => expect(screen.getByText('Panel + backend')).toBeTruthy());
    expect(screen.getAllByText('Webbee · dev').length).toBeGreaterThan(0);        // the person's own name for it
    expect(screen.getByText('Goal: ship the room')).toBeTruthy();
    expect(screen.getByText('the commit +1')).toBeTruthy();                       // two threads, one chip
    const card = document.querySelector('[data-node-id="mcp"][role="button"]') as HTMLElement;
    expect(card.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(card);
    await waitFor(() => expect(card.getAttribute('aria-pressed')).toBe('true'));
    expect(screen.getByText('Remove from Development')).toBeTruthy();
  });

  it('adds an agent from the list and saves the board with the version it was edited from', async () => {
    const saved: Array<{ version: number; doc: { boards: Array<{ agents: Record<string, unknown> }> } }> = [];
    stubFetch(saved);
    render(<AgentsRoom />);
    await waitFor(() => expect(screen.getByText('Development')).toBeTruthy());
    fireEvent.click(screen.getByText('Development'));
    await waitFor(() => expect(screen.getByLabelText('Add Webbee to this board')).toBeTruthy());
    fireEvent.click(screen.getByLabelText('Add Webbee to this board'));
    await waitFor(() => expect(saved.length).toBe(1), { timeout: 3000 });
    expect(saved[0].version).toBe(3);
    expect(Object.keys(saved[0].doc.boards[0].agents)).toContain('panel');
    await waitFor(() => expect(screen.getByText('Saved to your account')).toBeTruthy());
  });

  it('says the room is unavailable and shows no made-up agents', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 502, json: async () => ({}) })));
    render(<AgentsRoom />);
    await waitFor(() => expect(screen.getByText(/unavailable right now/)).toBeTruthy());
    expect(screen.queryByText('Webbee')).toBeNull();
  });

  it('writes to an agent whose tab allows the panel, and asks for consent on one that does not', async () => {
    acted.length = 0;
    stubFetch([]);
    render(<AgentsRoom />);
    await waitFor(() => expect(document.querySelector('[data-node-id="term"][role="button"]')).toBeTruthy());
    // term: an open terminal, the panel not allowed yet
    fireEvent.click(document.querySelector('[data-node-id="term"][role="button"]') as HTMLElement);
    await waitFor(() => expect(screen.getByText('Allow the panel to control this tab')).toBeTruthy());
    expect(screen.queryByLabelText('Write to it')).toBeNull();
    fireEvent.click(screen.getByText('Allow the panel to control this tab'));
    await waitFor(() => expect(acted).toEqual([{ id: 'term', action: 'allow' }]));
    // panel: not a terminal session -- said, with no button that would do nothing
    fireEvent.click(document.querySelector('[data-node-id="panel"][role="button"]') as HTMLElement);
    await waitFor(() => expect(screen.getByText(/cannot be reached from the panel yet/)).toBeTruthy());
  });
});
