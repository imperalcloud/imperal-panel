import { render, screen, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ChatProvider from './ChatProvider';
import PageChatMount from './PageChatMount';

vi.mock('./ChatClient', () => ({
  default: () => <div data-testid="chat-client">ChatClient</div>,
}));

beforeEach(() => {
  global.fetch = vi.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as any)
  ) as any;
});
afterEach(() => cleanup());

describe('ChatProvider + portals', () => {
  it('renders ChatClient into the hidden fallback when no page mounts', async () => {
    // ChatProvider creates a hidden body div as fallback; ChatClient portals there.
    await act(async () => {
      render(
        <ChatProvider userId="u1" userEmail="a@b" userRole="user">
          <div data-testid="app-content" />
        </ChatProvider>
      );
    });
    // ChatClient should be present (portaled into document.body hidden div)
    expect(screen.getByTestId('chat-client')).toBeDefined();
  });

  it('portals ChatClient into PageChatMount when mounted', async () => {
    await act(async () => {
      render(
        <ChatProvider userId="u1" userEmail="a@b" userRole="user">
          <PageChatMount className="page-mount-test" />
        </ChatProvider>
      );
    });
    // Chat client exists exactly once
    expect(screen.getAllByTestId('chat-client').length).toBe(1);
  });
});
