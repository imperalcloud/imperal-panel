import { describe, it, expect, afterEach, vi } from 'vitest';
import { isShortcutChord, isMacPlatform } from './platform';

/**
 * The launcher chord, pinned against the bug that shipped.
 *
 * Reported symptom: "on Mac it works, on every other computer Chrome does its
 * own thing". The cause was not the browser and not the platform check -- it
 * was matching `e.key`, the letter the LAYOUT produces. On a Cyrillic layout
 * the K key emits "л", the test never matched, and the browser kept Ctrl+K
 * for itself. macOS hid it because Command chords there report the Latin
 * letter whatever the layout is.
 */

function chord(init: Partial<KeyboardEvent>): KeyboardEvent {
  return {
    key: 'k',
    code: 'KeyK',
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...init,
  } as KeyboardEvent;
}

function setPlatform(value: string) {
  vi.stubGlobal('navigator', {
    userAgentData: { platform: value },
    platform: value,
    userAgent: value,
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('isShortcutChord', () => {
  it('fires on Windows/Linux with Ctrl', () => {
    setPlatform('Windows');
    expect(isMacPlatform()).toBe(false);
    expect(isShortcutChord(chord({ ctrlKey: true }), 'k')).toBe(true);
  });

  it('fires on macOS with Command, not Ctrl', () => {
    setPlatform('macOS');
    expect(isShortcutChord(chord({ metaKey: true }), 'k')).toBe(true);
    // Ctrl+K on macOS is "delete to end of line" inside text fields.
    expect(isShortcutChord(chord({ ctrlKey: true }), 'k')).toBe(false);
  });

  it('THE REGRESSION: fires on a Cyrillic layout, where the key emits "л"', () => {
    setPlatform('Windows');
    // Physical K, Russian layout: this is the exact event Chrome delivers.
    expect(isShortcutChord(chord({ ctrlKey: true, key: 'л' }), 'k')).toBe(true);
  });

  it('survives other non-Latin and remapped layouts too', () => {
    setPlatform('Linux');
    for (const key of ['к', 'ĸ', 't', 'K']) {
      expect(isShortcutChord(chord({ ctrlKey: true, key }), 'k')).toBe(true);
    }
  });

  it('falls back to the letter when the event carries no physical code', () => {
    setPlatform('Windows');
    // Some on-screen/IME keyboards send no `code`. Better the old behaviour
    // than no shortcut at all.
    expect(isShortcutChord(chord({ ctrlKey: true, code: '' }), 'k')).toBe(true);
  });

  it('ignores a different physical key that merely prints "k"', () => {
    setPlatform('Windows');
    expect(isShortcutChord(chord({ ctrlKey: true, code: 'KeyL', key: 'k' }), 'k')).toBe(false);
  });

  it('leaves Alt/Shift variants to whoever mounted them', () => {
    setPlatform('Windows');
    expect(isShortcutChord(chord({ ctrlKey: true, altKey: true }), 'k')).toBe(false);
    expect(isShortcutChord(chord({ ctrlKey: true, shiftKey: true }), 'k')).toBe(false);
  });

  it('requires a modifier at all', () => {
    setPlatform('Windows');
    expect(isShortcutChord(chord({}), 'k')).toBe(false);
  });
});
