/**
 * TDD: voice auto-play on stream completion.
 *
 * Tests the autoPlay prop added to VoiceMessagePlayer:
 *  - autoPlay=true + prefs enabled+autoplay  → toggle() called once
 *  - autoPlay=true + prefs disabled           → toggle() NOT called
 *  - autoPlay=false (history)                 → toggle() NOT called
 *  - re-render with autoPlay=true twice       → toggle() called only once (ref guard)
 */
import { render, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Stub HTMLMediaElement so jsdom doesn't throw
Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
  configurable: true, writable: true,
  value: vi.fn().mockResolvedValue(undefined),
});
Object.defineProperty(window.HTMLMediaElement.prototype, 'pause', {
  configurable: true, writable: true,
  value: vi.fn(),
});
URL.createObjectURL = vi.fn(() => 'blob:x');

// Mock fetch so the TTS HTTP call doesn't fail in jsdom
beforeEach(() => {
  vi.clearAllMocks();
  global.fetch = vi.fn().mockResolvedValue({
    blob: () => Promise.resolve(new Blob(['mp3'], { type: 'audio/mpeg' })),
  }) as any;
});

// The toggle mock, we inject this via useVoicePlayback mock
const mockToggle = vi.fn().mockResolvedValue(undefined);

vi.mock('@/hooks/use-voice-playback', () => ({
  useVoicePlayback: () => ({
    playing: false,
    progress: 0,
    speed: 1,
    toggle: mockToggle,
    cycleSpeed: vi.fn(),
  }),
}));

// ── Case 1: autoPlay=true, prefs enabled + autoplay → fires once ─────────────
describe('VoiceMessagePlayer autoPlay, prefs ON', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doMock('@/lib/voice-prefs', () => ({
      loadVoicePrefs: () => ({ enabled: true, autoplay: true, voice: 'alloy', reviewBeforeSend: false, defaultSpeed: 1 }),
    }));
  });

  it('calls toggle once when autoPlay=true and prefs enabled+autoplay', async () => {
    const { default: VoiceMessagePlayer } = await import('./VoiceMessagePlayer');
    await act(async () => {
      render(<VoiceMessagePlayer messageId="m1" text="Hello" autoPlay={true} />);
    });
    await waitFor(() => expect(mockToggle).toHaveBeenCalledTimes(1));
  });

  it('calls toggle only once on re-render with autoPlay=true', async () => {
    const { default: VoiceMessagePlayer } = await import('./VoiceMessagePlayer');
    const { rerender } = render(<VoiceMessagePlayer messageId="m1" text="Hello" autoPlay={true} />);
    await waitFor(() => expect(mockToggle).toHaveBeenCalledTimes(1));
    await act(async () => {
      rerender(<VoiceMessagePlayer messageId="m1" text="Hello" autoPlay={true} />);
    });
    // Still only once, ref guard prevents double-fire
    expect(mockToggle).toHaveBeenCalledTimes(1);
  });
});

// ── Case 2: autoPlay=true but prefs.enabled=false → no fire ──────────────────
describe('VoiceMessagePlayer autoPlay, prefs disabled', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doMock('@/lib/voice-prefs', () => ({
      loadVoicePrefs: () => ({ enabled: false, autoplay: true, voice: 'alloy', reviewBeforeSend: false, defaultSpeed: 1 }),
    }));
  });

  it('does NOT call toggle when prefs.enabled is false', async () => {
    const { default: VoiceMessagePlayer } = await import('./VoiceMessagePlayer');
    await act(async () => {
      render(<VoiceMessagePlayer messageId="m1" text="Hello" autoPlay={true} />);
    });
    // Wait a tick to confirm nothing fires
    await new Promise(r => setTimeout(r, 20));
    expect(mockToggle).not.toHaveBeenCalled();
  });

  it('does NOT call toggle when prefs.autoplay is false (even if enabled=true)', async () => {
    vi.doMock('@/lib/voice-prefs', () => ({
      loadVoicePrefs: () => ({ enabled: true, autoplay: false, voice: 'alloy', reviewBeforeSend: false, defaultSpeed: 1 }),
    }));
    const { default: VoiceMessagePlayer } = await import('./VoiceMessagePlayer');
    await act(async () => {
      render(<VoiceMessagePlayer messageId="m1" text="Hello" autoPlay={true} />);
    });
    await new Promise(r => setTimeout(r, 20));
    expect(mockToggle).not.toHaveBeenCalled();
  });
});

// ── Case 3: autoPlay=false (history messages) → no fire ──────────────────────
describe('VoiceMessagePlayer autoPlay, autoPlay=false (history)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.doMock('@/lib/voice-prefs', () => ({
      loadVoicePrefs: () => ({ enabled: true, autoplay: true, voice: 'alloy', reviewBeforeSend: false, defaultSpeed: 1 }),
    }));
  });

  it('does NOT call toggle when autoPlay=false regardless of prefs', async () => {
    const { default: VoiceMessagePlayer } = await import('./VoiceMessagePlayer');
    await act(async () => {
      render(<VoiceMessagePlayer messageId="m1" text="Hello" autoPlay={false} />);
    });
    await new Promise(r => setTimeout(r, 20));
    expect(mockToggle).not.toHaveBeenCalled();
  });

  it('does NOT call toggle when autoPlay is omitted (default=false)', async () => {
    const { default: VoiceMessagePlayer } = await import('./VoiceMessagePlayer');
    await act(async () => {
      render(<VoiceMessagePlayer messageId="m1" text="Hello" />);
    });
    await new Promise(r => setTimeout(r, 20));
    expect(mockToggle).not.toHaveBeenCalled();
  });
});
