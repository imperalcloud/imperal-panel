import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// This suite drives the streaming path (NEXT_PUBLIC_CHAT_STREAM_ENABLED=true),
// so ChatClient's module-level STREAMING_ENABLED flag must be captured with
// that env var already set -> dynamic import after vi.stubEnv, isolated in
// its own file so ChatClient.test.tsx's default (flag off) import is unaffected.

vi.mock('@/hooks/use-chat-context', () => ({
  useChatContext: () => ({ appId: 'assistant', resourceId: null, assistantName: 'Webbee', avatar: '/x' }),
}));
vi.mock('next/navigation', () => ({
  usePathname: vi.fn().mockReturnValue('/assistant'),
}));
vi.mock('@/lib/use-events', () => ({ useEvent: vi.fn() }));

window.HTMLElement.prototype.scrollIntoView = vi.fn();

// jsdom doesn't implement EventSource. The stream hook only needs
// addEventListener/removeEventListener/close -- this test never dispatches
// any stream event, so the turn stays "in flight" until handleStop tears it
// down, which is exactly the behavior under test.
class FakeEventSource {
  onerror: (() => void) | null = null;
  constructor(public url: string) {}
  addEventListener() {}
  removeEventListener() {}
  close() {}
}

let fetchCalls: Array<{ url: string; method: string }>;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_CHAT_STREAM_ENABLED', 'true');
  (global as any).EventSource = FakeEventSource;
  fetchCalls = [];
  global.fetch = vi.fn((url: string, init?: any) => {
    const method = init?.method || 'GET';
    fetchCalls.push({ url: String(url), method });
    const u = String(url);
    if (u.endsWith('/cancel')) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'cancelling' }) } as any);
    }
    if (u === '/api/assistant/messages' && method === 'POST') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ assistant_message_id: 'amid-1' }) } as any);
    }
    if (u.includes('/messages')) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as any);
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ name: 'Webbee' }) } as any);
  }) as any;
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  delete (global as any).EventSource;
});

describe('ChatClient handleStop (streaming turn in flight)', () => {
  it('POSTs the BFF cancel route for the streaming message and tears down the sending UI', async () => {
    vi.resetModules();
    const { default: ChatClient } = await import('./ChatClient');

    render(<ChatClient userId="u1" userEmail="a@b" userRole="user" />);

    const textarea = screen.getByPlaceholderText(/Message/) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    // Once the POST resolves with assistant_message_id, the button flips to Stop.
    const stopBtn = await screen.findByRole('button', { name: 'Stop' });
    expect((stopBtn as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(stopBtn);

    await waitFor(() =>
      expect(
        fetchCalls.some((c) => c.url === '/api/assistant/messages/amid-1/cancel' && c.method === 'POST'),
      ).toBe(true),
    );

    // Teardown mirrors the stream-done path: back to an idle Send button.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy());
  });

  it('still tears down the UI when the cancel fetch itself fails (advisory, best-effort)', async () => {
    vi.resetModules();
    global.fetch = vi.fn((url: string, init?: any) => {
      const method = init?.method || 'GET';
      const u = String(url);
      if (u.endsWith('/cancel')) return Promise.reject(new Error('network down'));
      if (u === '/api/assistant/messages' && method === 'POST') {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({ assistant_message_id: 'amid-2' }) } as any);
      }
      if (u.includes('/messages')) return Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as any);
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ name: 'Webbee' }) } as any);
    }) as any;

    const { default: ChatClient } = await import('./ChatClient');
    render(<ChatClient userId="u1" userEmail="a@b" userRole="user" />);

    const textarea = screen.getByPlaceholderText(/Message/) as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    const stopBtn = await screen.findByRole('button', { name: 'Stop' });
    fireEvent.click(stopBtn);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy());
  });
});
