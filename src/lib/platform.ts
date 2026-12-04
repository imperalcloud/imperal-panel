/**
 * Which modifier key this machine uses for app shortcuts.
 *
 * WHY THIS IS ITS OWN MODULE: the shortcut is handled in one component and
 * *described* in another. When each decided for itself what platform it was
 * on, the two could disagree -- a tooltip promising one key while the
 * listener waits for another is worse than no tooltip at all. Both now read
 * this.
 *
 * WHY NOT `metaKey || ctrlKey`: accepting both looks generous and is actually
 * wrong on both platforms. On macOS, Ctrl+K is a real system binding inside
 * text fields (delete to end of line), so swallowing it breaks typing. On
 * Windows and Linux, Meta is the Windows/Super key, which belongs to the
 * desktop, not to us. Each platform has exactly one correct chord, so we
 * honour exactly one.
 *
 * DETECTION: `navigator.userAgentData.platform` is the supported field;
 * `navigator.platform` is deprecated but still the only signal in browsers
 * that have not shipped the replacement, so it is the fallback rather than
 * the primary. Both are absent on the server, where this returns false --
 * see SHORTCUT_HINT_SSR below for why that default matters.
 */

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;

  const uaData = (navigator as Navigator & {
    userAgentData?: { platform?: string };
  }).userAgentData;

  const platform = uaData?.platform || navigator.platform || '';
  if (/mac/i.test(platform)) return true;

  // iPadOS reports itself as "MacIntel" above; this catches the rest of the
  // touch family, which pairs with a hardware keyboard often enough to matter.
  return /iphone|ipad|ipod/i.test(navigator.userAgent || '');
}

/**
 * True when THIS keyboard event is the launcher chord for THIS platform.
 *
 * MATCH THE PHYSICAL KEY, NOT THE PRINTED LETTER.
 *
 * `e.key` is what the active keyboard LAYOUT produces. With a Cyrillic layout
 * the K key emits "л", so a `e.key === 'k'` test simply never fires and the
 * browser's own Ctrl+K (focus the address bar / search) wins instead. That is
 * exactly the reported symptom: the launcher opens on macOS but on Windows and
 * Linux "Chrome does its own thing".
 *
 * macOS hid the bug rather than escaping it: for Command chords, browsers
 * there report the LATIN letter regardless of layout, so the same broken test
 * passed on one platform and failed on every other. A shortcut that depends on
 * which alphabet you type in is not a shortcut.
 *
 * `e.code` is the physical key ("KeyK"), identical on QWERTY, ЙЦУКЕН, AZERTY
 * and Dvorak-with-a-Cyrillic-layer. It is the primary test; `e.key` stays as a
 * fallback for the rare software keyboard that sends no code at all.
 */
export function isShortcutChord(e: KeyboardEvent, key: string): boolean {
  const physical = `Key${key.toUpperCase()}`;
  const matches = e.code ? e.code === physical : e.key.toLowerCase() === key.toLowerCase();
  if (!matches) return false;
  // Alt/Shift variants are different chords and belong to whoever mounted them.
  if (e.altKey || e.shiftKey) return false;
  return isMacPlatform() ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
}

/**
 * The hint rendered before the platform is known.
 *
 * The server has no navigator, so a component that branched during render
 * would emit one string on the server and possibly another on the client's
 * first paint -- a hydration mismatch. Every consumer starts from this value
 * and switches after mount.
 *
 * The PC form is the SSR default deliberately: it is the majority platform,
 * so the fewest people ever see a flicker.
 */
export const SHORTCUT_HINT_SSR = 'Ctrl+K';

/** Human-readable chord for this machine, e.g. "\u2318K" or "Ctrl+K". */
export function shortcutHint(key = 'K'): string {
  const k = key.toUpperCase();
  return isMacPlatform() ? `\u2318${k}` : `Ctrl+${k}`;
}
