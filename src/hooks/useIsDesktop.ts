'use client';
import { useCallback, useSyncExternalStore } from 'react';

/**
 * SSR-safe responsive breakpoint. useSyncExternalStore makes the FIRST client
 * render already reflect the real viewport (no post-mount layout swap / chat
 * remount), while the server snapshot is desktop so SSR + hydration agree (no
 * mismatch). On a phone React reconciles from the desktop server snapshot to the
 * mobile client snapshot synchronously before paint, no visible shell flash.
 */
export function useIsDesktop(query = '(min-width: 1024px)'): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    const mql = window.matchMedia(query);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  const getSnapshot = useCallback(() => window.matchMedia(query).matches, [query]);
  return useSyncExternalStore(subscribe, getSnapshot, () => true);
}
