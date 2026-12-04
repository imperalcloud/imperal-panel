/**
 * Contract tests for the pinned-apps model.
 *
 * The rail and the launchpad are built on these functions, and their failure
 * mode is quiet: a lost ordering or a duplicate id does not throw, it just
 * makes someone's dock subtly wrong a week later. So the properties pinned
 * here are the ones a refactor can break without any type error:
 *
 *   - the attribute is UNTRUSTED input (it is a plain string on an account,
 *     writable by any client that can PATCH it),
 *   - the user's ORDER is data, not a rendering detail,
 *   - revoked access must remove a tile on its own,
 *   - the cap must refuse silently-losing writes.
 */
import { describe, it, expect } from 'vitest';
import {
  parsePinned,
  serializePinned,
  resolvePinned,
  togglePin,
  movePin,
  searchApps,
  MAX_PINNED,
  DEFAULT_PINNED,
  type PinnableApp,
} from './pinned-apps';

const app = (id: string, name?: string): PinnableApp => ({
  extension_id: id,
  display_name: name ?? id,
});

// ── parsePinned: hostile input ─────────────────────────────────────────────

describe('parsePinned', () => {
  it('reads the comma-separated attribute form', () => {
    expect(parsePinned('mail,tasks,notes')).toEqual(['mail', 'tasks', 'notes']);
  });

  it('accepts an array too (the gateway may hand back either)', () => {
    expect(parsePinned(['mail', 'tasks'])).toEqual(['mail', 'tasks']);
  });

  it('trims whitespace around ids', () => {
    expect(parsePinned(' mail , tasks ')).toEqual(['mail', 'tasks']);
  });

  it('drops duplicates, keeping first position', () => {
    expect(parsePinned('mail,tasks,mail')).toEqual(['mail', 'tasks']);
  });

  it('drops empty segments from a trailing or doubled comma', () => {
    expect(parsePinned('mail,,tasks,')).toEqual(['mail', 'tasks']);
  });

  it('returns [] for anything that is not a string or array', () => {
    expect(parsePinned(null)).toEqual([]);
    expect(parsePinned(undefined)).toEqual([]);
    expect(parsePinned(42)).toEqual([]);
    expect(parsePinned({ mail: true })).toEqual([]);
  });

  it('ignores non-string members inside an array', () => {
    expect(parsePinned(['mail', 7, null, 'tasks'])).toEqual(['mail', 'tasks']);
  });

  it('caps at MAX_PINNED so a hand-edited attribute cannot flood the rail', () => {
    const many = Array.from({ length: MAX_PINNED + 10 }, (_, i) => `app${i}`);
    expect(parsePinned(many.join(','))).toHaveLength(MAX_PINNED);
  });
});

describe('serializePinned', () => {
  it('round-trips through parse', () => {
    const ids = ['mail', 'tasks', 'notes'];
    expect(parsePinned(serializePinned(ids))).toEqual(ids);
  });

  it('caps on write as well as on read', () => {
    const many = Array.from({ length: MAX_PINNED + 5 }, (_, i) => `app${i}`);
    expect(serializePinned(many).split(',')).toHaveLength(MAX_PINNED);
  });

  it('produces an empty string for an empty list (clears the attribute)', () => {
    expect(serializePinned([])).toBe('');
  });
});

// ── resolvePinned: the rail's actual content ───────────────────────────────

describe('resolvePinned', () => {
  const available = [app('mail'), app('tasks'), app('notes'), app('admin')];

  it("keeps the USER'S order, not the gateway's", () => {
    // available is mail,tasks,notes,... — the pin list disagrees, and wins.
    expect(resolvePinned(['notes', 'mail'], available)).toEqual(['notes', 'mail']);
  });

  it('drops ids the user can no longer open', () => {
    // 'ghost' was uninstalled or had access revoked: no tile, no cleanup pass.
    expect(resolvePinned(['mail', 'ghost', 'notes'], available)).toEqual(['mail', 'notes']);
  });

  it('falls back to the defaults when nothing is pinned', () => {
    const out = resolvePinned([], available);
    expect(out.length).toBeGreaterThan(0);
    for (const id of out) expect(DEFAULT_PINNED).toContain(id);
  });

  it('intersects the defaults too — never invents a tile the user lacks', () => {
    const out = resolvePinned([], [app('mail')]);
    expect(out).toEqual(['mail']);
  });

  it('returns [] when the user has nothing at all', () => {
    expect(resolvePinned([], [])).toEqual([]);
  });

  it('falls back to defaults when every pinned id became invalid', () => {
    // Not the same as "user unpinned everything": everything they pinned is
    // simply gone, so an empty rail would look like a bug.
    const out = resolvePinned(['ghost1', 'ghost2'], available);
    for (const id of out) expect(DEFAULT_PINNED).toContain(id);
  });
});

// ── togglePin / movePin: arrangement ───────────────────────────────────────

describe('togglePin', () => {
  it('appends rather than prepends, so existing tiles do not shift', () => {
    expect(togglePin(['mail', 'tasks'], 'notes')).toEqual(['mail', 'tasks', 'notes']);
  });

  it('removes an already-pinned app', () => {
    expect(togglePin(['mail', 'tasks'], 'mail')).toEqual(['tasks']);
  });

  it('refuses past the cap and says so BY IDENTITY', () => {
    // The caller distinguishes "nothing changed" from "changed" by reference,
    // and surfaces a message instead of silently dropping the pin.
    const full = Array.from({ length: MAX_PINNED }, (_, i) => `app${i}`);
    expect(togglePin(full, 'extra')).toBe(full);
  });

  it('can still UNPIN when at the cap (otherwise the rail would be stuck)', () => {
    const full = Array.from({ length: MAX_PINNED }, (_, i) => `app${i}`);
    expect(togglePin(full, 'app0')).toHaveLength(MAX_PINNED - 1);
  });

  it('ignores an empty id', () => {
    const list = ['mail'];
    expect(togglePin(list, '')).toBe(list);
  });
});

describe('movePin', () => {
  it('moves an app up', () => {
    expect(movePin(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
  });

  it('moves an app down', () => {
    expect(movePin(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
  });

  it('is a no-op at the edges rather than an error', () => {
    const list = ['a', 'b', 'c'];
    expect(movePin(list, 'a', -1)).toBe(list);
    expect(movePin(list, 'c', 1)).toBe(list);
  });

  it('is a no-op for an unknown id', () => {
    const list = ['a', 'b'];
    expect(movePin(list, 'zzz', 1)).toBe(list);
  });
});

// ── searchApps: ranking, not filtering ─────────────────────────────────────

describe('searchApps', () => {
  const apps = [
    app('gmail-bridge', 'Gmail Bridge'),
    app('mail', 'Mail'),
    app('marketplace', 'Marketplace'),
    app('notes', 'Notes'),
  ];

  it('returns everything for an empty query', () => {
    expect(searchApps(apps, '')).toHaveLength(apps.length);
    expect(searchApps(apps, '   ')).toHaveLength(apps.length);
  });

  it('ranks exact match first, then prefix, then substring', () => {
    // "mail" must not be buried under "Gmail Bridge" just because that
    // contains the letters.
    const out = searchApps(apps, 'mail').map((a) => a.extension_id);
    expect(out[0]).toBe('mail');
    expect(out).toContain('gmail-bridge');
    expect(out).not.toContain('notes');
  });

  it('matches on display name as well as id', () => {
    const out = searchApps(apps, 'Marketplace').map((a) => a.extension_id);
    expect(out[0]).toBe('marketplace');
  });

  it('is case-insensitive', () => {
    expect(searchApps(apps, 'MAIL')[0].extension_id).toBe('mail');
  });

  it('keeps incoming order within a tier (no reshuffle mid-typing)', () => {
    const tied = [app('alpha-tool', 'Alpha Tool'), app('beta-tool', 'Beta Tool')];
    expect(searchApps(tied, 'tool').map((a) => a.extension_id)).toEqual([
      'alpha-tool',
      'beta-tool',
    ]);
  });

  it('returns [] when nothing matches', () => {
    expect(searchApps(apps, 'zzzz')).toEqual([]);
  });
});
