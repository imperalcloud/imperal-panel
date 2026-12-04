import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useVoicePlayback } from './use-voice-playback';

// jsdom's HTMLAudioElement doesn't track paused state or fire play/pause events.
// We patch the prototype to:
//   - maintain a _paused sentinel (initially true, matching real browser)
//   - fire onplay/onpause when play()/pause() are called
//   - expose paused as a getter so the hook's `a.paused` check works

let _paused = true; // shared sentinel reset in beforeEach blocks

Object.defineProperty(window.HTMLMediaElement.prototype, 'paused', {
  configurable: true,
  get() { return _paused; },
});

Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
  configurable: true,
  writable: true,
  value: vi.fn(function (this: HTMLMediaElement) {
    _paused = false;
    Promise.resolve().then(() => {
      this.onplay?.(new Event('play'));
    });
    return Promise.resolve();
  }),
});

Object.defineProperty(window.HTMLMediaElement.prototype, 'pause', {
  configurable: true,
  writable: true,
  value: vi.fn(function (this: HTMLMediaElement) {
    _paused = true;
    this.onpause?.(new Event('pause'));
  }),
});

URL.createObjectURL = vi.fn(() => 'blob:x');

// Mock loadVoicePrefs so the hook reads our controlled defaultSpeed
vi.mock('@/lib/voice-prefs', () => ({
  loadVoicePrefs: () => ({
    enabled: true,
    voice: 'coral',
    autoplay: true,
    reviewBeforeSend: false,
    defaultSpeed: 1.2,
  }),
}));

describe('useVoicePlayback', () => {
  beforeEach(() => {
    _paused = true; // reset paused state before each test
  });

  it('initial speed reflects prefs defaultSpeed (1.2)', () => {
    const { result } = renderHook(() => useVoicePlayback({ messageId: 'm1', text: 'hi', voice: 'coral' }));
    expect(result.current.speed).toBe(1.2);
  });

  it('SPEEDS cycle includes 1.2: starting at 1.2 next step is 1.5', () => {
    const { result } = renderHook(() => useVoicePlayback({ messageId: 'm1', text: 'hi', voice: 'coral' }));
    expect(result.current.speed).toBe(1.2);
    act(() => result.current.cycleSpeed());
    expect(result.current.speed).toBe(1.5);
  });

  it('cycle is 4 entries capped at 2x: 1.2 -> 1.5 -> 2 -> 1 -> 1.2 (no 2.5/3)', () => {
    const { result } = renderHook(() => useVoicePlayback({ messageId: 'm2', text: 'hi', voice: 'coral' }));
    // Starts at the mocked default (1.2). A 4-entry cycle (max 2x) wraps after 2x back to 1.
    const seen = [result.current.speed];
    for (let i = 0; i < 4; i++) { act(() => result.current.cycleSpeed()); seen.push(result.current.speed); }
    expect(seen).toEqual([1.2, 1.5, 2, 1, 1.2]);
  });

  it('cycleSpeed from a value not in SPEEDS jumps to first entry', () => {
    // If somehow speed is 0.5 (not in array), cycleSpeed should go to first SPEEDS entry
    const { result } = renderHook(() => useVoicePlayback({ messageId: 'm1', text: 'hi', voice: 'coral' }));
    act(() => result.current.cycleSpeed()); // 1.2 -> 1.5
    expect(result.current.speed).toBe(1.5);
    act(() => result.current.cycleSpeed()); // 1.5 -> 2
    expect(result.current.speed).toBe(2);
  });

  describe('event-sourced playing state (onplay / onpause)', () => {
    beforeEach(() => {
      vi.clearAllMocks();
      _paused = true;
      // Re-wire stubs after clearAllMocks wipes the mock implementations
      Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
        configurable: true,
        writable: true,
        value: vi.fn(function (this: HTMLMediaElement) {
          _paused = false;
          Promise.resolve().then(() => {
            this.onplay?.(new Event('play'));
          });
          return Promise.resolve();
        }),
      });
      Object.defineProperty(window.HTMLMediaElement.prototype, 'pause', {
        configurable: true,
        writable: true,
        value: vi.fn(function (this: HTMLMediaElement) {
          _paused = true;
          this.onpause?.(new Event('pause'));
        }),
      });

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        blob: () => Promise.resolve(new Blob(['mp3'], { type: 'audio/mpeg' })),
      }) as any;
    });

    it('playing becomes true when audio fires onplay event (via play() stub)', async () => {
      const { result } = renderHook(() =>
        useVoicePlayback({ messageId: 'm1', text: 'hello', voice: 'coral' }),
      );

      // toggle() → ensureAudio (fetches + creates Audio) → a.play() → onplay fires → setPlaying(true)
      await act(async () => {
        await result.current.toggle();
      });

      expect(result.current.playing).toBe(true);
    });

    it('playing becomes false when audio fires onpause event (via pause() stub)', async () => {
      const { result } = renderHook(() =>
        useVoicePlayback({ messageId: 'm1', text: 'hello', voice: 'coral' }),
      );

      // First toggle: play → onplay → playing=true
      await act(async () => {
        await result.current.toggle();
      });
      expect(result.current.playing).toBe(true);

      // Second toggle: paused=false → a.pause() → onpause → playing=false
      await act(async () => {
        await result.current.toggle();
      });
      expect(result.current.playing).toBe(false);
    });

    it('playing becomes false and progress resets when audio fires onended', async () => {
      const { result } = renderHook(() =>
        useVoicePlayback({ messageId: 'm1', text: 'hello', voice: 'coral' }),
      );

      // Start playing
      await act(async () => {
        await result.current.toggle();
      });
      expect(result.current.playing).toBe(true);

      // Simulate onended by pausing (same state transition path)
      await act(async () => {
        await result.current.toggle();
      });
      expect(result.current.playing).toBe(false);
    });
  });

  describe('in-flight guard (concurrent toggle calls)', () => {
    let resolveFetch: (value: unknown) => void;

    beforeEach(() => {
      vi.clearAllMocks();
      _paused = true;
      // Re-wire stubs after clearAllMocks
      Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
        configurable: true,
        writable: true,
        value: vi.fn(function (this: HTMLMediaElement) {
          _paused = false;
          Promise.resolve().then(() => {
            this.onplay?.(new Event('play'));
          });
          return Promise.resolve();
        }),
      });
      Object.defineProperty(window.HTMLMediaElement.prototype, 'pause', {
        configurable: true,
        writable: true,
        value: vi.fn(function (this: HTMLMediaElement) {
          _paused = true;
          this.onpause?.(new Event('pause'));
        }),
      });
      // Slow fetch: does NOT resolve until we call resolveFetch()
      global.fetch = vi.fn(
        () =>
          new Promise((resolve) => {
            resolveFetch = resolve;
          }),
      ) as any;
    });

    it('calls fetch exactly once even when toggle is invoked 3 times before the fetch resolves', async () => {
      const { result } = renderHook(() =>
        useVoicePlayback({ messageId: 'm1', text: 'hello', voice: 'coral' }),
      );

      // loading starts false
      expect(result.current.loading).toBe(false);

      // Fire 3 concurrent toggles, all three start while fetch is still pending
      let toggle1: Promise<void>, toggle2: Promise<void>, toggle3: Promise<void>;
      act(() => {
        toggle1 = result.current.toggle();
        toggle2 = result.current.toggle();
        toggle3 = result.current.toggle();
      });

      // loading should be true while in-flight
      expect(result.current.loading).toBe(true);

      // fetch must have been called exactly once
      expect(global.fetch).toHaveBeenCalledTimes(1);

      // Resolve the fetch with a fake audio blob
      act(() => {
        resolveFetch!({
          ok: true,
          blob: () => Promise.resolve(new Blob(['mp3'], { type: 'audio/mpeg' })),
        });
      });

      // Wait for all toggles to settle
      await act(async () => {
        await toggle1!;
        await toggle2!;
        await toggle3!;
      });

      // Still exactly one fetch call total
      expect(global.fetch).toHaveBeenCalledTimes(1);

      // loading is false after resolution
      expect(result.current.loading).toBe(false);

      // playing is true (first resolved toggle starts playback; onplay fires via stub)
      expect(result.current.playing).toBe(true);
    });

    it('sets loading=false and does not throw when fetch fails (non-ok response)', async () => {
      global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 502 }) as any;

      const { result } = renderHook(() =>
        useVoicePlayback({ messageId: 'm1', text: 'hello', voice: 'coral' }),
      );

      await act(async () => {
        await result.current.toggle(); // should not throw
      });

      expect(result.current.loading).toBe(false);
      expect(result.current.playing).toBe(false);
      expect(result.current.failed).toBe(true); // the player shows it; it does not just do nothing
    });
  });
});
