import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useChatContext } from './use-chat-context';

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(),
}));

import { usePathname } from 'next/navigation';

describe('useChatContext', () => {
  it('maps /mail to mail app with the unified Webbee identity', () => {
    (usePathname as any).mockReturnValue('/mail');
    const { result } = renderHook(() => useChatContext());
    expect(result.current).toEqual({
      appId: 'mail', resourceId: null,
      assistantName: 'Webbee', avatar: '',
    });
  });

  it('maps /notes/abc123 to notes app with resourceId and the Webbee identity', () => {
    (usePathname as any).mockReturnValue('/notes/abc123');
    const { result } = renderHook(() => useChatContext());
    expect(result.current.appId).toBe('notes');
    expect(result.current.resourceId).toBe('abc123');
    expect(result.current.assistantName).toBe('Webbee');
  });

  it('maps /cases/xyz to cases app', () => {
    (usePathname as any).mockReturnValue('/cases/xyz');
    const { result } = renderHook(() => useChatContext());
    expect(result.current.appId).toBe('cases');
    expect(result.current.resourceId).toBe('xyz');
  });

  it('maps /ext/my-ext to ext app', () => {
    (usePathname as any).mockReturnValue('/ext/my-ext');
    const { result } = renderHook(() => useChatContext());
    expect(result.current.appId).toBe('ext');
    expect(result.current.resourceId).toBe('my-ext');
  });

  it('keeps one assistant identity (name=Webbee, no per-route avatar) across every context', () => {
    for (const path of ['/mail', '/notes/x', '/cases/y', '/ext/z', '/admin', '/assistant', '/whatever']) {
      (usePathname as any).mockReturnValue(path);
      const { result } = renderHook(() => useChatContext());
      expect(result.current.assistantName).toBe('Webbee');
      expect(result.current.avatar).toBe('');
    }
  });

  it('maps /assistant to default context', () => {
    (usePathname as any).mockReturnValue('/assistant');
    const { result } = renderHook(() => useChatContext());
    expect(result.current.appId).toBe('assistant');
    expect(result.current.resourceId).toBeNull();
    expect(result.current.assistantName).toBe('Webbee');
  });

  it('maps /admin to admin app', () => {
    (usePathname as any).mockReturnValue('/admin');
    const { result } = renderHook(() => useChatContext());
    expect(result.current.appId).toBe('admin');
    expect(result.current.resourceId).toBeNull();
  });

  it('returns default for unknown routes', () => {
    (usePathname as any).mockReturnValue('/whatever');
    const { result } = renderHook(() => useChatContext());
    expect(result.current.appId).toBe('assistant');
    expect(result.current.assistantName).toBe('Webbee');
  });
});
