'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  PINNED_ATTR,
  parsePinned,
  serializePinned,
  togglePin,
} from '@/lib/pinned-apps';

/**
 * The pinned-apps dock state.
 *
 * WHERE THE STATE LIVES: the account attribute `pinned_apps`, so the same
 * person gets the same dock on their laptop and their phone. The
 * localStorage copy here is a FIRST-PAINT device only -- without it the rail
 * visibly rearranges itself on every page load while the round-trip
 * finishes.
 *
 * WHY PINNING IS OPTIMISTIC: the new order renders immediately and the
 * attribute is written in the background. A dock that freezes for a network
 * call feels broken even when it is working perfectly. If the write fails the
 * local state still matches what the user asked for, and the next load
 * re-reads the server copy -- worst case a pin does not survive a reload,
 * which is far better than a rail that stalls on every click.
 */

const PINNED_CACHE_KEY = 'imperal:sidebar:pinned:v1';

function readPinnedCache(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return parsePinned(localStorage.getItem(PINNED_CACHE_KEY));
  } catch {
    return [];
  }
}

function writePinnedCache(ids: string[]) {
  try {
    localStorage.setItem(PINNED_CACHE_KEY, serializePinned(ids));
  } catch {
    /* private mode / quota -- the cache is an optimisation, never required */
  }
}

export function usePinnedApps() {
  const [pinned, setPinned] = useState<string[]>([]);

  // Render one: whatever this device last saw.
  useEffect(() => {
    setPinned(readPinnedCache());
  }, []);

  // Then the authoritative copy from the account, which may have changed on
  // another device. Only overwrites when the account actually has a list, so
  // a fresh profile does not wipe what this device just painted.
  useEffect(() => {
    fetch('/api/me/attributes')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        const remote = parsePinned(data?.attributes?.[PINNED_ATTR]);
        if (remote.length > 0) {
          setPinned(remote);
          writePinnedCache(remote);
        }
      })
      .catch(() => {});
  }, []);

  const toggle = useCallback((appId: string) => {
    setPinned((prev) => {
      const next = togglePin(prev, appId);
      // At the cap togglePin returns the SAME array by identity, which is the
      // signal that nothing changed -- no write, no re-render.
      if (next === prev) return prev;
      writePinnedCache(next);
      fetch('/api/me/attributes', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [PINNED_ATTR]: serializePinned(next) }),
      }).catch(() => {});
      return next;
    });
  }, []);

  return { pinned, toggle };
}
