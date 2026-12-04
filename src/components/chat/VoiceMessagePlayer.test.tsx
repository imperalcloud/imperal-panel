import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// Stub HTMLMediaElement.play / pause, fire onplay/onpause so event-sourced
// playing state (from use-voice-playback) is driven correctly in tests.
Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
  configurable: true,
  writable: true,
  value: vi.fn(function (this: HTMLMediaElement) {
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
    this.onpause?.(new Event('pause'));
  }),
});
URL.createObjectURL = vi.fn(() => 'blob:x');

// Mock loadVoicePrefs, new defaults: coral, 1.2
vi.mock('@/lib/voice-prefs', () => ({
  loadVoicePrefs: () => ({ enabled: true, voice: 'coral', autoplay: false, reviewBeforeSend: false, defaultSpeed: 1.2 }),
}));

import VoiceMessagePlayer from './VoiceMessagePlayer';

beforeEach(() => {
  vi.clearAllMocks();
  // Re-wire stubs after clearAllMocks wipes the mock implementations
  Object.defineProperty(window.HTMLMediaElement.prototype, 'play', {
    configurable: true,
    writable: true,
    value: vi.fn(function (this: HTMLMediaElement) {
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
      this.onpause?.(new Event('pause'));
    }),
  });
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    blob: () => Promise.resolve(new Blob(['mp3'], { type: 'audio/mpeg' })),
  }) as any;
});

describe('VoiceMessagePlayer', () => {
  it('renders a play button', () => {
    render(<VoiceMessagePlayer messageId="m1" text="Hello world" />);
    expect(screen.getByRole('button', { name: /play/i })).toBeInTheDocument();
  });

  it('renders speed pill showing 1.2× (default from prefs)', () => {
    render(<VoiceMessagePlayer messageId="m1" text="Hello world" />);
    expect(screen.getByText('1.2×')).toBeInTheDocument();
  });

  it('cycles speed to 1.5× after clicking the speed pill (1.2 → 1.5)', () => {
    render(<VoiceMessagePlayer messageId="m1" text="Hello world" />);
    fireEvent.click(screen.getByText('1.2×'));
    expect(screen.getByText('1.5×')).toBeInTheDocument();
  });

  it('shows a PAUSE button (aria-label=Pause) when playing is true', async () => {
    render(<VoiceMessagePlayer messageId="m1" text="Hello world" />);
    fireEvent.click(screen.getByRole('button', { name: /play/i }));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(
      '/api/voice/speak',
      expect.objectContaining({ method: 'POST' }),
    ));
    // onplay fires asynchronously after play() resolves → playing=true → Pause button
    await waitFor(() => expect(screen.getByRole('button', { name: /pause/i })).toBeInTheDocument());
  });

  it('shows PLAY button (aria-label=Play) when not playing', () => {
    render(<VoiceMessagePlayer messageId="m1" text="Hello world" />);
    expect(screen.getByRole('button', { name: /play/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /pause/i })).not.toBeInTheDocument();
  });

  it('calls fetch /api/voice/speak when play is clicked and shows pause button', async () => {
    render(<VoiceMessagePlayer messageId="m1" text="Hello world" />);
    fireEvent.click(screen.getByRole('button', { name: /play/i }));
    await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(
      '/api/voice/speak',
      expect.objectContaining({ method: 'POST' }),
    ));
    await waitFor(() => expect(screen.getByRole('button', { name: /pause/i })).toBeInTheDocument());
  });

  it('shows play button disabled (spinner) while audio is loading', async () => {
    let resolveFetch: (value: unknown) => void;
    global.fetch = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    ) as any;

    render(<VoiceMessagePlayer messageId="m1" text="Hello world" />);
    fireEvent.click(screen.getByRole('button', { name: /play/i }));

    // Button should be disabled while loading
    await waitFor(() => {
      const btn = screen.getByRole('button', { name: /play/i });
      expect(btn).toBeDisabled();
    });

    // Resolve the fetch
    resolveFetch!({
      ok: true,
      blob: () => Promise.resolve(new Blob(['mp3'], { type: 'audio/mpeg' })),
    });

    // After resolution, onplay fires → playing=true → button shows pause
    await waitFor(() => expect(screen.getByRole('button', { name: /pause/i })).not.toBeDisabled());
  });
});
