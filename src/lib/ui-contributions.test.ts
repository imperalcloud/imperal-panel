/**
 * Contract tests for the Panel side of `@ext.tray` / `@ext.menu_item`.
 *
 * These are not "does TypeScript compile" tests -- tsc already answers that.
 * They pin the three properties that survive a refactor only if someone
 * deliberately checks them:
 *
 *   1. ORDER IS TOTAL. Two extensions that both leave `order` at the SDK
 *      default must still render in the same sequence on every machine and
 *      every reload. Sorting by `order` alone leaves ties to whatever order
 *      the gateway happened to serialise the apps in -- which is stable right
 *      up until it isn't.
 *
 *   2. GARBAGE CANNOT REACH THE SHELL. This payload arrives via a manifest a
 *      developer hand-edits and a gateway deployed independently of this
 *      bundle. A typo'd zone, a string where a number belongs, a null in the
 *      array -- none of it may throw inside the top bar, because the top bar
 *      is what renders the rest of the app.
 *
 *   3. RESERVED SECTIONS STAY RESERVED. `account` and `footer` hold identity
 *      and Sign out. An extension that asks for them lands in `main` instead;
 *      it never sits next to the logout button.
 */
import { describe, it, expect } from 'vitest';
import {
  normalizeTrayZone,
  normalizeMenuSection,
  normalizeTrayItem,
  normalizeMenuItem,
  compareContributions,
  collectContributions,
  groupTrayByZone,
  groupMenuBySection,
  TRAY_ZONE_ORDER,
  PLATFORM_ORDER_CEILING,
  type ExtensionRecord,
} from './ui-contributions';

// ── Zones and sections ─────────────────────────────────────────────────────

describe('normalizeTrayZone', () => {
  it('keeps the three real zones', () => {
    expect(normalizeTrayZone('status')).toBe('status');
    expect(normalizeTrayZone('actions')).toBe('actions');
    expect(normalizeTrayZone('system')).toBe('system');
  });

  it('falls back to status for anything unrecognised', () => {
    // A typo in a manifest must not make the item vanish -- it lands in the
    // default zone, where the author will see it and fix the typo.
    expect(normalizeTrayZone('sytsem')).toBe('status');
    expect(normalizeTrayZone('')).toBe('status');
    expect(normalizeTrayZone(undefined)).toBe('status');
    expect(normalizeTrayZone(null)).toBe('status');
    expect(normalizeTrayZone(42)).toBe('status');
    expect(normalizeTrayZone({ zone: 'system' })).toBe('status');
  });
});

describe('normalizeMenuSection', () => {
  it('accepts the two contributable sections', () => {
    expect(normalizeMenuSection('main')).toBe('main');
    expect(normalizeMenuSection('admin')).toBe('admin');
  });

  it('refuses the reserved sections', () => {
    // account = identity block, footer = Sign out. Extensions may not put a
    // button next to logout, however politely they ask.
    expect(normalizeMenuSection('account')).toBe('main');
    expect(normalizeMenuSection('footer')).toBe('main');
  });

  it('falls back to main for anything else', () => {
    expect(normalizeMenuSection('danger-zone')).toBe('main');
    expect(normalizeMenuSection(undefined)).toBe('main');
    expect(normalizeMenuSection(7)).toBe('main');
  });
});

// ── Item normalisation ─────────────────────────────────────────────────────

describe('normalizeTrayItem', () => {
  it('maps the SDK manifest shape', () => {
    const item = normalizeTrayItem('acme', {
      tray_id: 'sync',
      icon: 'RefreshCw',
      tooltip: 'Sync status',
      zone: 'actions',
      order: 5,
    });
    /*
     * `toEqual`, not `toMatchObject`, ON PURPOSE: this test's job is to make
     * a silent addition to the tray contract impossible. A manifest that says
     * nothing about presentation must still come out fully specified, so both
     * optional fields appear here with their DEFAULTS -- and those defaults
     * are the pre-existing rendering, so an old manifest keeps looking
     * exactly as it did.
     */
    expect(item).toEqual({
      appId: 'acme',
      trayId: 'sync',
      icon: 'RefreshCw',
      tooltip: 'Sync status',
      zone: 'actions',
      order: 5,
      badgeStyle: 'corner',
      iconColor: 'default',
      key: 'acme:sync',
    });
  });

  it('reads a declared icon colour, and folds the badge vocabulary into it', () => {
    // An author who already coloured a badge 'red' should not have to learn a
    // second vocabulary for the glyph beside it, so the badge words are
    // accepted as aliases and resolve to the SAME token as their canonical
    // twin -- otherwise a red badge and a "red" icon could drift apart.
    expect(normalizeTrayItem('a', { tray_id: 'x', icon_color: 'danger' })?.iconColor).toBe('danger');
    expect(normalizeTrayItem('a', { tray_id: 'x', icon_color: 'red' })?.iconColor).toBe('danger');
    expect(normalizeTrayItem('a', { tray_id: 'x', icon_color: 'green' })?.iconColor).toBe('success');
    expect(normalizeTrayItem('a', { tray_id: 'x', icon_color: 'amber' })?.iconColor).toBe('warning');
    // camelCase is accepted too: the manifest is snake_case, but a payload
    // reaching the Panel by another route should not silently lose its colour.
    expect(normalizeTrayItem('a', { tray_id: 'x', iconColor: 'primary' })?.iconColor).toBe('primary');
  });

  it('never blanks a glyph over a bad colour', () => {
    // THE POINT OF THE FALLBACK: a typo means "no opinion about the colour",
    // which renders exactly like every item did before the colour existed --
    // inheriting the strip's own ink. It must never mean a hidden, blank or
    // arbitrarily-tinted icon, because a misspelling in a manifest would then
    // take an indicator away from the user rather than just leaving it plain.
    expect(normalizeTrayItem('a', { tray_id: 'x', icon_color: 'chartreuse' })?.iconColor).toBe('default');
    expect(normalizeTrayItem('a', { tray_id: 'x', icon_color: '#ff0000' })?.iconColor).toBe('default');
    expect(normalizeTrayItem('a', { tray_id: 'x', icon_color: 42 })?.iconColor).toBe('default');
    expect(normalizeTrayItem('a', { tray_id: 'x' })?.iconColor).toBe('default');
  });

  it('drops items with no id', () => {
    // No id = no stable React key = the renderer would reuse the wrong node
    // when a sibling unmounts. Better to not render it at all.
    expect(normalizeTrayItem('acme', { icon: 'Circle' })).toBeNull();
    expect(normalizeTrayItem('acme', { tray_id: '' })).toBeNull();
    expect(normalizeTrayItem('acme', null)).toBeNull();
    expect(normalizeTrayItem('acme', 'nope')).toBeNull();
  });

  it('supplies a default icon rather than rendering nothing', () => {
    const item = normalizeTrayItem('acme', { tray_id: 'x' });
    expect(item?.icon).toBe('Circle');
    expect(item?.zone).toBe('status');
  });

  it('coerces a non-numeric order to the documented default', () => {
    // pydantic would have rejected this server-side, but the manifest can be
    // hand-edited and the gateway ships independently of this bundle.
    expect(normalizeTrayItem('a', { tray_id: 'x', order: 'soon' })?.order)
      .toBe(PLATFORM_ORDER_CEILING);
    expect(normalizeTrayItem('a', { tray_id: 'x', order: NaN })?.order)
      .toBe(PLATFORM_ORDER_CEILING);
  });
});

describe('normalizeMenuItem', () => {
  it('maps the SDK manifest shape', () => {
    const item = normalizeMenuItem('acme', {
      item_id: 'portal',
      label: 'Billing portal',
      icon: 'CreditCard',
      section: 'main',
      path: '/billing',
      order: 10,
      danger: false,
    });
    expect(item).toMatchObject({
      appId: 'acme',
      itemId: 'portal',
      label: 'Billing portal',
      path: '/billing',
      section: 'main',
      key: 'acme:portal',
    });
  });

  it('falls back to the id when no label is given', () => {
    expect(normalizeMenuItem('acme', { item_id: 'portal' })?.label).toBe('portal');
  });

  it('treats danger as strictly boolean', () => {
    // A truthy string must not paint a menu entry red by accident.
    expect(normalizeMenuItem('a', { item_id: 'x', danger: 'yes' })?.danger).toBe(false);
    expect(normalizeMenuItem('a', { item_id: 'x', danger: 1 })?.danger).toBe(false);
    expect(normalizeMenuItem('a', { item_id: 'x', danger: true })?.danger).toBe(true);
  });
});

// ── Ordering ───────────────────────────────────────────────────────────────

describe('compareContributions', () => {
  it('sorts by order first', () => {
    const a = { order: 5, key: 'z:z' };
    const b = { order: 50, key: 'a:a' };
    expect(compareContributions(a, b)).toBeLessThan(0);
  });

  it('breaks ties by key, so equal orders are still deterministic', () => {
    // THE POINT OF THIS TEST. Every extension that omits `order` gets 100.
    // With a partial sort, three such items render in gateway-serialisation
    // order -- stable in dev, and then not stable in production.
    const a = { order: 100, key: 'alpha:x' };
    const b = { order: 100, key: 'beta:x' };
    expect(compareContributions(a, b)).toBeLessThan(0);
    expect(compareContributions(b, a)).toBeGreaterThan(0);
    expect(compareContributions(a, a)).toBe(0);
  });
});

// ── Collection ─────────────────────────────────────────────────────────────

const rec = (appId: string, ui: unknown): ExtensionRecord =>
  ({ app_id: appId, ui } as ExtensionRecord);

describe('collectContributions', () => {
  it('returns empty arrays for nothing at all', () => {
    expect(collectContributions(null)).toEqual({ tray: [], menu: [] });
    expect(collectContributions(undefined)).toEqual({ tray: [], menu: [] });
    expect(collectContributions([])).toEqual({ tray: [], menu: [] });
  });

  it('ignores records with no ui block', () => {
    // 26 of 26 apps looked like this the day before the gateway started
    // sending `ui`, and most will keep looking like this.
    const out = collectContributions([
      rec('plain', undefined),
      rec('also-plain', null),
      rec('empty', {}),
    ]);
    expect(out.tray).toHaveLength(0);
    expect(out.menu).toHaveLength(0);
  });

  it('collects across apps and sorts globally', () => {
    const out = collectContributions([
      rec('beta', { tray: [{ tray_id: 'b', order: 100 }] }),
      rec('alpha', { tray: [{ tray_id: 'a', order: 100 }] }),
      rec('early', { tray: [{ tray_id: 'e', order: 1 }] }),
    ]);
    expect(out.tray.map((t) => t.key)).toEqual(['early:e', 'alpha:a', 'beta:b']);
  });

  it('survives a malformed payload without throwing', () => {
    // Every one of these is something a hand-edited manifest can produce.
    const out = collectContributions([
      rec('a', { tray: 'not-an-array' }),
      rec('b', { tray: [null, 42, 'x', { no_id: true }] }),
      rec('c', { menu: { item_id: 'not-in-an-array' } }),
      rec('d', { tray: [{ tray_id: 'ok' }] }),
    ]);
    expect(out.tray.map((t) => t.key)).toEqual(['d:ok']);
    expect(out.menu).toHaveLength(0);
  });

  it('skips records with no app_id', () => {
    // Without an app id there is nothing to dispatch a menu action TO.
    const out = collectContributions([
      { ui: { tray: [{ tray_id: 'orphan' }] } } as ExtensionRecord,
    ]);
    expect(out.tray).toHaveLength(0);
  });
});

// ── Grouping ───────────────────────────────────────────────────────────────

describe('groupTrayByZone', () => {
  it('always returns every zone, even when empty', () => {
    // The renderer maps over TRAY_ZONE_ORDER and indexes the result; a missing
    // key would be an undefined .map() at the top of the shell.
    const grouped = groupTrayByZone([]);
    for (const zone of TRAY_ZONE_ORDER) {
      expect(grouped[zone]).toEqual([]);
    }
  });

  it('files each item under its own zone', () => {
    const { tray } = collectContributions([
      rec('a', {
        tray: [
          { tray_id: 's', zone: 'status' },
          { tray_id: 'y', zone: 'system' },
          { tray_id: 'c', zone: 'actions' },
        ],
      }),
    ]);
    const grouped = groupTrayByZone(tray);
    expect(grouped.status.map((t) => t.trayId)).toEqual(['s']);
    expect(grouped.actions.map((t) => t.trayId)).toEqual(['c']);
    expect(grouped.system.map((t) => t.trayId)).toEqual(['y']);
  });
});

describe('groupMenuBySection', () => {
  it('returns both contributable sections', () => {
    const grouped = groupMenuBySection([]);
    expect(grouped.main).toEqual([]);
    expect(grouped.admin).toEqual([]);
  });

  it('routes a reserved section into main', () => {
    const { menu } = collectContributions([
      rec('a', { menu: [{ item_id: 'sneaky', section: 'footer' }] }),
    ]);
    const grouped = groupMenuBySection(menu);
    expect(grouped.main.map((m) => m.itemId)).toEqual(['sneaky']);
    expect(grouped.admin).toEqual([]);
  });
});
