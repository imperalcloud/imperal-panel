import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import VoiceSettings from './VoiceSettings';

beforeEach(() => { localStorage.clear(); });

it('lists voices from the API', async () => {
  global.fetch = vi.fn(async (url: any) => {
    if (String(url).includes('/reply-pref')) {
      return new Response(JSON.stringify({ reply_mode: 'off' }), { status: 200 });
    }
    return new Response(
      JSON.stringify([{ id: 'alloy', label: 'Alloy' }, { id: 'nova', label: 'Nova' }]),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as any;
  render(<VoiceSettings />);
  expect(await screen.findByRole('option', { name: /alloy/i })).toBeTruthy();
  expect(await screen.findByRole('option', { name: /nova/i })).toBeTruthy();
});

it('renders nothing when voice is unavailable (403)', async () => {
  global.fetch = vi.fn(async () => new Response('', { status: 403 })) as any;
  const { container } = render(<VoiceSettings />);
  await waitFor(() => expect(container.textContent || '').not.toMatch(/Loading/i));
  expect(container.textContent).toBe('');
});

it('reflects the server reply preference (toggle pressed when on)', async () => {
  global.fetch = vi.fn(async (url: any) => {
    if (String(url).includes('/reply-pref')) {
      return new Response(JSON.stringify({ reply_mode: 'on' }), { status: 200 });
    }
    return new Response(JSON.stringify([{ id: 'alloy', label: 'Alloy' }]), { status: 200 });
  }) as any;
  render(<VoiceSettings />);
  // only the "Webbee replies with voice" toggle carries aria-pressed
  expect(await screen.findByRole('button', { pressed: true })).toBeTruthy();
});

it('a sample that cannot be made is said beside the button and the button comes back', async () => {
  // Owner report 2026-11-22: the gateway answered 502 and "Playing..." spun forever.
  global.fetch = vi.fn(async (url: any) => {
    const u = String(url);
    if (u.includes('/reply-pref')) return new Response(JSON.stringify({ reply_mode: 'off' }), { status: 200 });
    if (u.includes('/api/voice/speak')) return new Response('{"detail":"speech synthesis failed"}', { status: 502 });
    return new Response(JSON.stringify([{ id: 'Kore', label: 'Kore' }]), { status: 200 });
  }) as any;
  render(<VoiceSettings />);
  const button = await screen.findByRole('button', { name: /play sample/i });
  fireEvent.click(button);
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toMatch(/the server answered 502/); // the reason is said, not guessed
  const again = await screen.findByRole('button', { name: /play sample/i });
  expect((again as HTMLButtonElement).disabled).toBe(false);
});

describe('sample playback and the browser error event', () => {
  // A stand-in for HTMLAudioElement the test can drive.
  class FakeAudio {
    static last: FakeAudio;
    onplaying: (() => void) | null = null;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    currentTime = 0;
    paused = true;
    error: { code: number; message: string } | null = null;
    constructor(public src: string) { FakeAudio.last = this; }
    play = vi.fn(async () => {});
  }
  const speakOk = () => {
    global.fetch = vi.fn(async (url: any) => {
      const u = String(url);
      if (u.includes('/reply-pref')) return new Response(JSON.stringify({ reply_mode: 'off' }), { status: 200 });
      if (u.includes('/api/voice/speak')) return { ok: true, status: 200, blob: async () => new Blob(['ID3']) };
      return new Response(JSON.stringify([{ id: 'Kore', label: 'Kore' }]), { status: 200 });
    }) as any;
    vi.stubGlobal('Audio', FakeAudio);
    (URL as any).createObjectURL = vi.fn(() => 'blob:sample');
  };

  it('an error event after the sound started ends the sample without "Could not play"', async () => {
    speakOk();
    render(<VoiceSettings />);
    fireEvent.click(await screen.findByRole('button', { name: /play sample/i }));
    await waitFor(() => expect(FakeAudio.last?.play).toHaveBeenCalled());
    FakeAudio.last.onplaying?.();
    FakeAudio.last.error = { code: 3, message: 'decode' };
    FakeAudio.last.onerror?.();
    const button = await screen.findByRole('button', { name: /play sample/i });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a rejected play() with no sound is said with its reason', async () => {
    speakOk();
    class Silent extends FakeAudio { play = vi.fn(async () => { throw Object.assign(new Error('not allowed'), { name: 'NotAllowedError' }); }); }
    vi.stubGlobal('Audio', Silent);
    render(<VoiceSettings />);
    fireEvent.click(await screen.findByRole('button', { name: /play sample/i }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/NotAllowedError/);
  });

  // Owner report 2026-11-22, Chrome 158: "AbortError: The play() request was interrupted because the
  // media was removed from the document" - and the sample was heard in full.
  it('a rejected play() while the element reports it is playing shows nothing', async () => {
    speakOk();
    class Running extends FakeAudio {
      paused = false;
      play = vi.fn(async () => { throw Object.assign(new Error('removed from the document'), { name: 'AbortError' }); });
    }
    vi.stubGlobal('Audio', Running);
    render(<VoiceSettings />);
    fireEvent.click(await screen.findByRole('button', { name: /play sample/i }));
    await waitFor(() => expect(FakeAudio.last?.play).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole('alert')).toBeNull();
    // the sample ends by itself and the button comes back
    FakeAudio.last.onended?.();
    const button = await screen.findByRole('button', { name: /play sample/i });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  });

  it('an error event before any sound is still said', async () => {
    speakOk();
    render(<VoiceSettings />);
    fireEvent.click(await screen.findByRole('button', { name: /play sample/i }));
    await waitFor(() => expect(FakeAudio.last?.play).toHaveBeenCalled());
    FakeAudio.last.onerror?.();
    expect(await screen.findByRole('alert')).toBeTruthy();
  });
});
