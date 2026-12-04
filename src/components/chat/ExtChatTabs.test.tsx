import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ChatProvider from './ChatProvider';
import ExtChatTabs from './ExtChatTabs';

vi.mock('./ChatClient', () => ({
  default: ({ appId }: { appId?: string }) => (
    <div data-testid="chat-client">{appId ? `ext:${appId}` : 'assistant'}</div>
  ),
}));
vi.mock('@/components/AssistantAvatar', () => ({ default: () => <span data-testid="avatar" /> }));
vi.mock('@/components/AppIcon', () => ({ default: () => <span data-testid="ext-icon" /> }));

beforeEach(() => {
  global.fetch = vi.fn(() =>
    Promise.resolve({ ok: true, json: () => Promise.resolve([]) } as any)
  ) as any;
});
afterEach(() => cleanup());

function setup() {
  const sendRef = { current: null } as any;
  return render(
    <ChatProvider userId="u1" userEmail="a@b" userRole="user">
      <ExtChatTabs
        extId="billing" extName="Billing"
        userId="u1" userEmail="a@b" userRole="user" sendRef={sendRef}
      />
    </ChatProvider>
  );
}

describe('ExtChatTabs', () => {
  it('defaults to the extension tab', async () => {
    await act(async () => { setup(); });
    expect(screen.getByRole('tab', { name: /Billing/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: /Webbee/ }).getAttribute('aria-selected')).toBe('false');
  });

  it('mounts both the global assistant (via portal claim) and the per-ext chat', async () => {
    await act(async () => { setup(); });
    expect(screen.getByText('assistant')).toBeDefined();   // global ChatClient mounted by PageChatMount
    expect(screen.getByText('ext:billing')).toBeDefined();  // per-ext ChatClient
  });

  it('switches to the assistant (Webbee) tab on click', async () => {
    await act(async () => { setup(); });
    const asst = screen.getByRole('tab', { name: /Webbee/ });
    await act(async () => { fireEvent.click(asst); });
    expect(asst.getAttribute('aria-selected')).toBe('true');
  });

  it('returns to the ext tab when shell:send fires', async () => {
    await act(async () => { setup(); });
    await act(async () => { fireEvent.click(screen.getByRole('tab', { name: /Webbee/ })); });
    await act(async () => { window.dispatchEvent(new CustomEvent('shell:send', { detail: { message: 'hi' } })); });
    expect(screen.getByRole('tab', { name: /Billing/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('dispatches imperal:chat-reveal when a tab is activated (re-pins a previously hidden chat)', async () => {
    await act(async () => { setup(); });
    const spy = vi.fn();
    window.addEventListener('imperal:chat-reveal', spy);
    await act(async () => { fireEvent.click(screen.getByRole('tab', { name: /Webbee/ })); });
    expect(spy).toHaveBeenCalled();
    window.removeEventListener('imperal:chat-reveal', spy);
  });
});
