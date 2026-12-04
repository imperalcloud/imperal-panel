'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  accessibleExtensions,
  normalizeExtension,
  type Extension,
} from '@/lib/shell/use-extensions';
import {
  collectContributions,
  type TrayContribution,
  type MenuContribution,
} from '@/lib/ui-contributions';

/**
 * Everything the top bar needs to draw itself, fetched once.
 *
 * WHY IT IS A HOOK: this was ~140 lines living inside the component that
 * renders the bar -- six parallel requests, a localStorage cache, an
 * optimistic settings toggle and a cross-tab event listener, all interleaved
 * with JSX. Pulling it out leaves the bar as composition, and makes the data
 * rules readable on their own.
 *
 * TWO CORRECTIONS CAME WITH THE MOVE, both real bugs rather than tidying:
 *
 *  1. `system` SURVIVES NOW. The old inline mapper built each record by hand
 *     and dropped the flag, so every consumer downstream -- the mobile drawer
 *     most visibly -- could not tell a platform app from a user app. It now
 *     normalises through the SAME function the rail uses, so both surfaces
 *     see identical records.
 *
 *  2. THE DEAD CACHE WRITE IS GONE. This used to mirror extensions into
 *     'imperal:sidebar:extensions' for the rail to read. The rail moved to a
 *     versioned key long ago and never read it again: a write nobody read,
 *     kept alive by a comment claiming it mattered. The rail's own hook owns
 *     that cache now.
 *
 * FIRST PAINT: the cache answers instantly and the network corrects it a
 * moment later. The bar is above the fold on every route, so an empty flash
 * would be the most visible thing on the screen.
 */

const CACHE_KEY_NAV = 'imperal:nav:data';
const TZ_OVERRIDE_KEY = 'imperal:user:timezone';

/**
 * The tray/menu contributions, cached so the FIRST paint knows who owns which
 * tray slot.
 *
 * THE TWO-ICONS BUG THIS EXISTS TO KILL. `publishedBy` withdraws a built-in
 * only once the owning extension is known to serve that slot -- and the
 * contribution list used to start EMPTY on every load, because the nav cache
 * stores extensions through `normalizeExtension`, which keeps four fields and
 * drops `ui`. The tray declaration lives in `ui`. So it could not be
 * re-derived from the cache at all: the first render had no idea billing owned
 * the balance, drew the platform's own hard-coded counter, and that counter
 * had time to fetch and paint the FULL number before the network answered and
 * swapped it for the extension's. Two different icons, one after the other,
 * on every single reload -- exactly as reported.
 *
 * Versioned on purpose: a shape change bumps the key, the read misses once,
 * and the load behaves exactly as it did before this cache existed. That is
 * strictly better than validating a shape by hand and rendering a wrong one.
 */
const CACHE_KEY_SURFACES = 'imperal:nav:surfaces:v1';

interface CachedSurfaces {
  tray: TrayContribution[];
  menu: MenuContribution[];
}

function readSurfaceCache(): CachedSurfaces {
  const empty: CachedSurfaces = { tray: [], menu: [] };
  if (typeof window === 'undefined') return empty;
  try {
    const parsed = JSON.parse(localStorage.getItem(CACHE_KEY_SURFACES) || 'null');
    if (!parsed || typeof parsed !== 'object') return empty;
    const tray = Array.isArray(parsed.tray) ? parsed.tray : [];
    const menu = Array.isArray(parsed.menu) ? parsed.menu : [];
    /* `key` and `appId` are what the tray indexes by; an entry missing either
       would key a React child on `undefined` and collide with its siblings. */
    const sound = (x: unknown): boolean =>
      !!x && typeof x === 'object'
      && typeof (x as { key?: unknown }).key === 'string'
      && typeof (x as { appId?: unknown }).appId === 'string';
    if (!tray.every(sound) || !menu.every(sound)) return empty;
    return { tray, menu };
  } catch {
    return empty;
  }
}

function writeSurfaceCache(surfaces: CachedSurfaces) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CACHE_KEY_SURFACES, JSON.stringify(surfaces));
  } catch {
    /* private mode / quota -- the cache is an optimisation, never required */
  }
}

export interface NavData {
  extensions: Extension[];
  assistantEnabled: boolean;
  assistantName: string;
  assistantAvatar: string;
  timezone: string;
  automationsCount: number;
  confirmationEnabled: boolean;
  canToggleConfirmation: boolean;
  automationsEnabled: boolean;
  marketplaceEnabled: boolean;
  /** Per-agency Panel branding; falls back to the platform logo. */
  agencyId: string;
  agencyName: string;
  logoUrl: string;
  logoDarkUrl: string;
}

export const NAV_DEFAULTS: NavData = {
  extensions: [],
  assistantEnabled: true,
  assistantName: '',
  assistantAvatar: '',
  timezone: 'UTC',
  automationsCount: 0,
  confirmationEnabled: true,
  canToggleConfirmation: true,
  automationsEnabled: true,
  marketplaceEnabled: true,
  agencyId: 'default',
  agencyName: 'Default Agency',
  logoUrl: '/imperal-logo.svg',
  logoDarkUrl: '',
};

function readNavCache(): NavData {
  if (typeof window === 'undefined') return NAV_DEFAULTS;
  try {
    const raw = localStorage.getItem(CACHE_KEY_NAV);
    const base = raw ? { ...NAV_DEFAULTS, ...JSON.parse(raw) } : NAV_DEFAULTS;
    // SystemClock owns the timezone override, so it wins over the cached copy.
    const tzOverride = localStorage.getItem(TZ_OVERRIDE_KEY);
    if (tzOverride) base.timezone = tzOverride;
    return base;
  } catch {
    return NAV_DEFAULTS;
  }
}

function writeNavCache(data: Partial<NavData>) {
  if (typeof window === 'undefined') return;
  try {
    const merged = { ...readNavCache(), ...data };
    localStorage.setItem(CACHE_KEY_NAV, JSON.stringify(merged));
  } catch {
    /* private mode / quota -- the cache is an optimisation, never required */
  }
}

/**
 * Attribute values arrive as strings, booleans or nothing at all, and an
 * ABSENT flag means "on": these gates default to enabled, so a missing
 * attribute must not read as a deliberate "off".
 */
function isTruthy(val: unknown): boolean {
  if (val === undefined || val === null) return true;
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    return val.toLowerCase() !== 'false' && val !== '0' && val !== '';
  }
  return !!val;
}

export function useNavData() {
  const [navData, setNavData] = useState<NavData>(NAV_DEFAULTS);
  const [mounted, setMounted] = useState(false);

  // Panel surfaces contributed by extensions (SDK >= 5.10.0), derived from the
  // SAME response the bar already fetches -- no extra request, and no chance
  // of the tray disagreeing with the rail about which apps the user has.
  //
  // Deliberately NOT persisted: the nav cache is strictly shaped, and a shape
  // bump costs every user a flicker on the next deploy. Re-deriving is one
  // pass over a couple of dozen records.
  const [trayContributions, setTrayContributions] = useState<TrayContribution[]>([]);
  const [menuContributions, setMenuContributions] = useState<MenuContribution[]>([]);
  /* Hydration-safe: both start EMPTY on the server and are filled from the
     cache in the same mount effect that fills `navData`, so the server and
     the first client render agree. React would otherwise warn -- and be
     right, since localStorage does not exist during SSR. */

  useEffect(() => {
    setNavData(readNavCache());
    /*
     * Restored HERE, beside navData, because these two must agree on the very
     * first painted render. `publishedBy` asks "does an extension own this
     * tray slot?" -- and an empty answer means the platform draws its own
     * hard-coded counter, which then fetches and paints a full-length number
     * before the network reply swaps it for the extension's item. Restoring
     * the extensions but not their surfaces guaranteed that swap on EVERY
     * load: it is the "two different icons" the user sees.
     */
    const cached = readSurfaceCache();
    if (cached.tray.length) setTrayContributions(cached.tray);
    if (cached.menu.length) setMenuContributions(cached.menu);
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    // Every request is independently tolerant: one failing endpoint must not
    // blank the whole bar, so failures simply leave the cached value standing.
    const fetchAll = async () => {
      const updates: Partial<NavData> = {};

      await Promise.allSettled([
        fetch('/api/me/extensions').then(async (r) => {
          if (!r.ok) return null;
          const data = await r.json();
          const accessible = accessibleExtensions(data?.extensions);
          updates.extensions = accessible.map(normalizeExtension);
          // Filtering by access FIRST is the point: an app the user cannot
          // open must not leave an icon behind in the tray or the menu.
          const surfaces = collectContributions(accessible);
          setTrayContributions(surfaces.tray);
          setMenuContributions(surfaces.menu);
          /* The network answer is the authority; persist it so the NEXT load can
             start from it instead of from the platform's stand-in. */
          writeSurfaceCache(surfaces);
          return updates.extensions;
        }).catch(() => null),

        fetch('/api/me/attributes').then(async (r) => {
          if (!r.ok) return null;
          const attrs = (await r.json())?.attributes || {};
          updates.assistantEnabled = isTruthy(attrs.assistant_enabled);
          updates.automationsEnabled = isTruthy(attrs.automations_enabled ?? true);
          updates.marketplaceEnabled = isTruthy(attrs.marketplace_enabled ?? true);
          if (attrs.timezone) updates.timezone = attrs.timezone;
          return attrs;
        }).catch(() => null),

        fetch('/api/automations/count').then(async (r) => {
          if (!r.ok) return null;
          const data = await r.json();
          updates.automationsCount = data?.count ?? 0;
          return data;
        }).catch(() => null),

        fetch('/api/platform/assistant').then(async (r) => {
          if (!r.ok) return null;
          const data = await r.json();
          if (data?.name) updates.assistantName = data.name;
          if (data?.avatar) updates.assistantAvatar = data.avatar;
          return data;
        }).catch(() => null),

        fetch('/api/settings').then(async (r) => {
          if (!r.ok) return null;
          const data = await r.json();
          updates.confirmationEnabled = data.confirmation_enabled ?? true;
          const policy = data.role_policy;
          updates.canToggleConfirmation = policy !== 'enforced' && policy !== 'disabled';
          return data;
        }).catch(() => null),

        fetch('/api/me/agency').then(async (r) => {
          if (!r.ok) return null;
          const data = await r.json();
          if (data?.agency_id) updates.agencyId = String(data.agency_id);
          if (data?.display_name) updates.agencyName = String(data.display_name);
          const s = data?.settings && typeof data.settings === 'object' ? data.settings : {};
          if (typeof s.logo_url === 'string' && s.logo_url) updates.logoUrl = s.logo_url;
          if (typeof s.logo_dark_url === 'string' && s.logo_dark_url) {
            updates.logoDarkUrl = s.logo_dark_url;
          }
          return data;
        }).catch(() => null),
      ]);

      // One state write for six responses: six separate setStates would mean
      // six renders of the bar during load.
      setNavData((prev) => {
        const merged = { ...prev, ...updates };
        writeNavCache(merged);
        return merged;
      });
    };

    fetchAll();
  }, [mounted]);

  // The Settings page edits the same flag from another route; without this the
  // bar would keep showing the stale value until a reload.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail && 'confirmation_enabled' in detail) {
        setNavData((prev) => {
          const updated = { ...prev, confirmationEnabled: detail.confirmation_enabled };
          writeNavCache(updated);
          return updated;
        });
      }
    };
    window.addEventListener('imperal:settings-changed', handler);
    return () => window.removeEventListener('imperal:settings-changed', handler);
  }, []);

  /** Optimistic: flips immediately, reverts if the server refuses. */
  const toggleConfirmation = useCallback(async () => {
    const next = !navData.confirmationEnabled;
    setNavData((prev) => ({ ...prev, confirmationEnabled: next }));
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmation_enabled: next }),
      });
      if (!res.ok) {
        setNavData((prev) => ({ ...prev, confirmationEnabled: !next }));
        return;
      }
      writeNavCache({ confirmationEnabled: next });
      window.dispatchEvent(new CustomEvent('imperal:settings-changed', {
        detail: { confirmation_enabled: next },
      }));
    } catch {
      setNavData((prev) => ({ ...prev, confirmationEnabled: !next }));
    }
  }, [navData.confirmationEnabled]);

  return { navData, trayContributions, menuContributions, toggleConfirmation };
}
