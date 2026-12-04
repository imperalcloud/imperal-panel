import { describe, it, expect } from 'vitest';
import {
  buildSections,
  flattenSections,
  prettyCategory,
  SYSTEM_TITLE,
  OTHER_TITLE,
  type SectionApp,
} from './launchpad-sections';

const app = (id: string, extra: Partial<SectionApp> = {}): SectionApp => ({
  extension_id: id,
  display_name: id,
  ...extra,
});

describe('prettyCategory', () => {
  it('sentence-cases a slug', () => {
    expect(prettyCategory('productivity')).toBe('Productivity');
    expect(prettyCategory('ai-tools')).toBe('AI tools');
    expect(prettyCategory('web_hosting')).toBe('Web hosting');
  });

  it('is empty for an empty category', () => {
    expect(prettyCategory('')).toBe('');
    expect(prettyCategory('   ')).toBe('');
  });
});

describe('buildSections', () => {
  it('puts the platform apps last, under System', () => {
    const sections = buildSections([
      app('admin', { system: true }),
      app('notes'),
      app('mail'),
    ]);
    expect(sections.map((s) => s.title)).toEqual([OTHER_TITLE, SYSTEM_TITLE]);
    expect(sections[1].apps.map((a) => a.extension_id)).toEqual(['admin']);
  });

  /**
   * The live account's real shape on the day this was built: category is
   * present in the API but empty on 26 of 30 records. The window must still
   * read as a deliberate layout, not as a heading over every single tile.
   */
  it('does not invent groups when the data has no categories', () => {
    const sections = buildSections([
      app('a'), app('b'), app('c'),
      app('billing', { system: true }),
    ]);
    expect(sections.map((s) => s.title)).toEqual([OTHER_TITLE, SYSTEM_TITLE]);
    expect(sections[0].apps).toHaveLength(3);
  });

  it('groups by category once two apps share one', () => {
    const sections = buildSections([
      app('mail', { category: 'productivity' }),
      app('notes', { category: 'productivity' }),
      app('gemini'),
    ]);
    expect(sections.map((s) => s.title)).toEqual(['Productivity', OTHER_TITLE]);
    expect(sections[0].apps.map((a) => a.extension_id)).toEqual(['mail', 'notes']);
  });

  it('a category of one is not a group', () => {
    const sections = buildSections([
      app('sharelock', { category: 'analysis' }),
      app('gemini'),
    ]);
    expect(sections.map((s) => s.title)).toEqual([OTHER_TITLE]);
    expect(sections[0].apps).toHaveLength(2);
  });

  it('is case- and separator-insensitive about categories', () => {
    const sections = buildSections([
      app('a', { category: 'Productivity' }),
      app('b', { category: 'productivity' }),
    ]);
    expect(sections).toHaveLength(1);
    expect(sections[0].apps).toHaveLength(2);
  });

  it('emits nothing for an empty list', () => {
    expect(buildSections([])).toEqual([]);
  });

  it('omits System entirely when the user has no platform apps', () => {
    const sections = buildSections([app('a'), app('b')]);
    expect(sections.map((s) => s.id)).toEqual(['own']);
  });
});

describe('flattenSections', () => {
  /**
   * The keyboard cursor is one index over this list. If it disagreed with
   * the render order, the arrow keys would highlight a different tile than
   * the eye expects -- which is exactly the bug sections could introduce.
   */
  it('returns the tiles in the order they are drawn', () => {
    const sections = buildSections([
      app('mail', { category: 'productivity' }),
      app('notes', { category: 'productivity' }),
      app('gemini'),
      app('admin', { system: true }),
    ]);
    expect(flattenSections(sections).map((a) => a.extension_id)).toEqual([
      'mail', 'notes', 'gemini', 'admin',
    ]);
  });

  it('never loses an app', () => {
    const apps = [
      app('a', { category: 'x' }), app('b', { category: 'x' }),
      app('c'), app('d', { system: true }), app('e', { system: true }),
    ];
    expect(flattenSections(buildSections(apps))).toHaveLength(apps.length);
  });
});
