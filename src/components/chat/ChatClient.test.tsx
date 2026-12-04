import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ChatClient from './ChatClient';

vi.mock('@/hooks/use-chat-context', () => ({
  useChatContext: () => ({ appId: 'assistant', resourceId: null, assistantName: 'Webbee', avatar: '/x' }),
}));

vi.mock('next/navigation', () => ({
  usePathname: vi.fn().mockReturnValue('/assistant'),
}));

// Mock the SSE hook to avoid EventSource in jsdom
vi.mock('@/lib/use-events', () => ({
  useEvent: vi.fn(),
}));

// jsdom doesn't implement scrollIntoView
window.HTMLElement.prototype.scrollIntoView = vi.fn();

let fetchCalls: string[];
beforeEach(() => {
  fetchCalls = [];
  global.fetch = vi.fn((url: string) => {
    fetchCalls.push(String(url));
    const body = String(url).includes('/messages') ? [] : { name: 'X' };
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as any);
  }) as any;
});

afterEach(() => cleanup());

describe('ChatClient mount', () => {
  it('fires exactly one /api/platform/assistant fetch on mount', async () => {
    render(<ChatClient userId="u1" userEmail="a@b" userRole="user" />);
    await waitFor(() => expect(fetchCalls.filter(u => u.includes('/api/platform/assistant')).length).toBe(1));
  });

  it('fires exactly one /api/assistant/messages fetch on mount', async () => {
    render(<ChatClient userId="u1" userEmail="a@b" userRole="user" />);
    await waitFor(() => expect(fetchCalls.filter(u => u === '/api/assistant/messages' || u.endsWith('/api/assistant/messages')).length).toBe(1));
  });

  it('shows the welcome onboarding for the empty hub chat', async () => {
    render(<ChatClient userId="u1" userEmail="a@b" userRole="user" />);
    await waitFor(() => expect(screen.getByText(/Welcome to Imperal Cloud/)).toBeTruthy());
  });

  it('shows the welcome onboarding even inside an empty extension chat', async () => {
    render(<ChatClient userId="u1" userEmail="a@b" userRole="user" appId="some-ext" />);
    await waitFor(() => expect(screen.getByText(/Welcome to Imperal Cloud/)).toBeTruthy());
  });
});
