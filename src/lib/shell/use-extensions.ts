'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useEvent } from '@/lib/use-events';

/**
 * The user's installed extensions, as the shell needs them.
 *
 * WHY THIS IS A MODULE AND NOT INLINE CODE: this exact fetch-normalise-cache
 * dance used to exist TWICE -- once in the rail and once in the top bar -- and
 * the two copies had already drifted. The rail kept `system` on each record;
 * the top bar dropped it. That is why the mobile drawer could not tell a
 * platform app from a user app: the flag never reached it. One loader, one
 * shape, both surfaces.
 *
 * The cache is a first-paint device, not a data store: it exists so the rail
 * draws the right tiles on render one instead of popping into place after a
 * round-trip. Anything it returns is replaced by the API answer moments later.
 */

export interface Extension {
  extension_id: string;
  display_name: string;
  /** True for the platform's own apps (admin, billing, developer, ...). */
  system: boolean;
  /**
   * The catalog category, when the gateway knows one -- '' otherwise.
   *
   * Carried (rather than dropped, as it used to be) so the launchpad can
   * group by it. Measured on the live account 2026-08-23: present on the
   * record but EMPTY for 26 of 30 installed apps, so anything consuming it
   * must treat '' as the normal case, not as an error.
   */
  category: string;
}

/** Bumped when the SHAPE changes: a stale entry from an older shape is
 *  discarded rather than rendered, which is what stops the rail from
 *  reshuffling itself one render after load. */
const CACHE_KEY = 'imperal:sidebar:extensions:v3';

/** Raw record as /api/me/extensions publishes it. */
interface ApiExtension {
  app_id?: string;
  name?: string;
  system?: boolean;
  /** Catalog category. Present in the payload, empty for most apps today. */
  category?: string;
  has_access?: boolean;
  enabled?: boolean;
  hidden_in_sidebar?: boolean;
}

/**
 * Which extensions this user may actually open.
 *
 * Access is filtered FIRST, everywhere, for a reason that is easy to get
 * wrong: an app the user cannot open must not leave a tile, a tray icon or a
 * menu row behind. Filtering later, per-surface, is how orphan icons that
 * 404 on click get shipped.
 */
export function accessibleExtensions(raw: unknown): ApiExtension[] {
  if (!Array.isArray(raw)) return [];
  return (raw as ApiExtension[]).filter(
    (e) => e && e.has_access !== false && e.enabled !== false,
  );
}

/** API record -> the shape every shell surface renders. */
export function normalizeExtension(e: ApiExtension): Extension {
  return {
    extension_id: e.app_id || '',
    display_name: e.name || e.app_id || '',
    system: !!e.system,
    category: (e.category || '').trim(),
  };
}

/**
 * `hidden_in_sidebar` hides an app from the RAIL specifically -- it is a
 * placement hint, not an access rule, so it is applied here rather than in
 * `accessibleExtensions` where it would wrongly hide the app everywhere.
 */
export function sidebarExtensions(raw: unknown): Extension[] {
  return accessibleExtensions(raw)
    .filter((e) => !e.hidden_in_sidebar)
    .map(normalizeExtension)
    .filter((e) => e.extension_id);
}

function readCache(): Extension[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
    if (!Array.isArray(parsed)) return [];
    // Reject entries from before `system` existed: rendering them would show
    // platform apps in the user's own list for one render, then jump. The same
    // reasoning now covers `category` (v3): an entry written before the
    // launchpad grouped by it would paint one ungrouped render and reshuffle.
    if (parsed.some((e) => typeof e?.system !== 'boolean')) return [];
    if (parsed.some((e) => typeof e?.category !== 'string')) return [];
    return parsed as Extension[];
  } catch {
    return [];
  }
}

function writeCache(exts: Extension[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(exts));
  } catch {
    /* private mode / quota -- the cache is an optimisation, never required */
  }
}

/**
 * Load the user's extensions and keep them fresh.
 *
 * Freshness comes from three directions, deliberately:
 *   - SSE `extension` / `config` events (another device, an admin action),
 *   - the `imperal:extensions-changed` window event, which the marketplace
 *     fires on install/uninstall so the shell updates in the SAME tab without
 *     waiting for the SSE round-trip,
 *   - one fetch on mount.
 */
export function useExtensions() {
  const [extensions, setExtensions] = useState<Extension[]>([]);
  const [ready, setReady] = useState(false);
  const fetched = useRef(false);

  // Paint from cache before the network answers. Runs after mount, never
  // during render, so the server HTML and the first client render agree.
  useEffect(() => {
    const cached = readCache();
    if (cached.length > 0) setExtensions(cached);
    setReady(true);
  }, []);

  const refresh = useCallback(() => {
    fetch('/api/me/extensions')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        const exts = sidebarExtensions(data?.extensions);
        writeCache(exts);
        setExtensions(exts);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!ready || fetched.current) return;
    fetched.current = true;
    refresh();
  }, [ready, refresh]);

  useEvent('extension', refresh);
  useEvent('config', refresh);

  useEffect(() => {
    window.addEventListener('imperal:extensions-changed', refresh);
    return () => window.removeEventListener('imperal:extensions-changed', refresh);
  }, [refresh]);

  return { extensions, ready, refresh };
}
