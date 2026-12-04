import { describe, it, expect, beforeEach } from 'vitest';
import { loadVoicePrefs, saveVoicePrefs } from './voice-prefs';

beforeEach(() => localStorage.clear());

describe('voice-prefs', () => {
  it('defaults are voice:coral, defaultSpeed:1.2 (new key v2)', () => {
    const d = loadVoicePrefs();
    expect(d.voice).toBe('coral');
    expect(d.defaultSpeed).toBe(1.2);
    expect(d.enabled).toBe(false);
    expect(d.autoplay).toBe(true);
  });

  it('round-trips saved prefs correctly', () => {
    const d = loadVoicePrefs();
    saveVoicePrefs({ ...d, enabled: true, voice: 'nova' });
    expect(loadVoicePrefs().voice).toBe('nova');
    expect(loadVoicePrefs().enabled).toBe(true);
    // defaultSpeed preserved when not changed
    expect(loadVoicePrefs().defaultSpeed).toBe(1.2);
  });

  it('clearing localStorage yields new defaults (coral, 1.2), old v1 key has no effect', () => {
    // Simulate an old v1 entry with legacy defaults
    localStorage.setItem('imperal:voice:prefs', JSON.stringify({ voice: 'alloy', defaultSpeed: 1 }));
    // New key should still return new defaults (old key not read)
    const d = loadVoicePrefs();
    expect(d.voice).toBe('coral');
    expect(d.defaultSpeed).toBe(1.2);
  });
});
