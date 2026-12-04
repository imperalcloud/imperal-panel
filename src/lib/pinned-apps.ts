/**
 * Pinned apps — the model behind the left rail and the launchpad.
 *
 * THE RULE THIS FILE ENFORCES: the rail shows what the user PINNED, in the
 * order they pinned it. Not "everything you have", which is what it used to
 * show and which stops being a dock the moment someone installs their tenth
 * app. Nothing is auto-added and nothing is auto-removed; the launchpad is
 * where the full catalogue lives.
 *
 * Persistence is an account attribute (`pinned_apps`, a comma-separated
 * string) rather than localStorage, because the same person opens this Panel
 * from a laptop and a phone and expects the same dock. That storage is a
 * plain string written by an API that does not know what an app_id is, so
 * everything coming back is treated as hostile: ids are trimmed, de-duped,
 * length-capped and — critically — intersected with the apps the user can
 * actually open right now. An app that was uninstalled, suspended or had its
 * access revoked disappears from the rail on its own, without a migration and
 * without a stale tile that 404s when clicked.
 *
 * The functions here are pure so the interesting parts (order, dedupe,
 * revocation, the empty-state default) are testable without rendering a
 * single pixel.
 */

/** Attribute key on the user account. Also the localStorage mirror suffix. */
export const PINNED_ATTR = 'pinned_apps';

/**
 * Hard cap on pinned apps.
 *
 * The rail is a vertical strip on a laptop screen: past roughly a dozen tiles
 * it scrolls, and a dock you have to scroll is just a worse launchpad. The
 * cap also bounds the attribute string, which travels in every session
 * payload.
 */
export const MAX_PINNED = 12;

/**
 * Apps pinned for a user who has never pinned anything.
 *
 * Deliberately NOT "all of them": a fresh account gets a rail with the
 * essentials and discovers the rest through the launchpad. These are matched
 * against what the user actually has, so an account without billing simply
 * gets a shorter default.
 */
export const DEFAULT_PINNED: readonly string[] = ['automations', 'notes', 'tasks', 'mail'];

export interface PinnableApp {
  extension_id: string;
  display_name: string;
  system?: boolean;
  /** Catalog category when known; '' for most apps today. */
  category?: string;
}

/**
 * Parse the stored attribute into ids.
 *
 * Accepts the comma-separated string the API stores, and tolerates an array
 * in case a caller hands us already-parsed data. Everything else — null,
 * a number, an object — yields an empty list rather than throwing: this runs
 * during the first paint of the shell.
 */
export function parsePinned(raw: unknown): string[] {
  let parts: unknown[];
  if (Array.isArray(raw)) {
    parts = raw;
  } else if (typeof raw === 'string') {
    parts = raw.split(',');
  } else {
    return [];
  }

  const out: string[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    if (typeof p !== 'string') continue;
    const id = p.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_PINNED) break;
  }
  return out;
}

/** Serialise ids back into the attribute's string form. */
export function serializePinned(ids: string[]): string {
  return ids.slice(0, MAX_PINNED).join(',');
}

/**
 * The ids that should actually render, given what the user can open.
 *
 * Two jobs, and the second is the one that matters:
 *
 *   1. Preserve the user's ORDER. `available` arrives in whatever order the
 *      gateway serialised it; the pin list is the user's arrangement and wins.
 *   2. Drop ids the user can no longer open. Uninstall an app and its tile
 *      leaves the rail by itself — no cleanup pass, no tile that 404s.
 *
 * When nothing is pinned we fall back to DEFAULT_PINNED, intersected the same
 * way, so a new account gets a sensible rail instead of an empty strip.
 */
export function resolvePinned(
  pinned: string[],
  available: PinnableApp[],
): string[] {
  const have = new Set(available.map((a) => a.extension_id));
  const kept = pinned.filter((id) => have.has(id));
  if (kept.length > 0) return kept.slice(0, MAX_PINNED);
  return DEFAULT_PINNED.filter((id) => have.has(id)).slice(0, MAX_PINNED);
}

/**
 * Toggle one app's pinned state, returning the NEW list.
 *
 * Appends rather than prepends: a newly pinned app should not shove the tile
 * the user aims at every day off its position. Returns the input untouched
 * when the cap is reached, so the caller can tell nothing changed by identity
 * and report it instead of silently dropping the request.
 */
export function togglePin(pinned: string[], appId: string): string[] {
  if (!appId) return pinned;
  if (pinned.includes(appId)) return pinned.filter((id) => id !== appId);
  if (pinned.length >= MAX_PINNED) return pinned;
  return [...pinned, appId];
}

/**
 * Move a pinned app one slot up or down. Out-of-range moves are no-ops rather
 * than errors — the caller is a drag handle or an arrow key, and neither
 * should have to bounds-check.
 */
export function movePin(pinned: string[], appId: string, delta: number): string[] {
  const from = pinned.indexOf(appId);
  if (from < 0) return pinned;
  const to = from + delta;
  if (to < 0 || to >= pinned.length) return pinned;
  const next = [...pinned];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Rank apps for the launchpad's search box.
 *
 * Ranking, not filtering: a user typing "ma" means Mail before Marketplace
 * before "Gmail-ish thing whose description mentions mail". The tiers are
 * exact id, prefix, then substring — so the thing you literally named is
 * never buried under something that merely contains those letters.
 */
export function searchApps<T extends PinnableApp>(apps: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return apps;

  const scored: { app: T; score: number }[] = [];
  for (const app of apps) {
    const id = app.extension_id.toLowerCase();
    const name = (app.display_name || '').toLowerCase();

    let score = -1;
    if (id === q || name === q) score = 0;
    else if (name.startsWith(q) || id.startsWith(q)) score = 1;
    else if (name.includes(q) || id.includes(q)) score = 2;

    if (score >= 0) scored.push({ app, score });
  }

  // Stable within a tier: equal scores keep the incoming (alphabetical) order
  // rather than reshuffling as the user types another character.
  return scored
    .map((s, i) => ({ ...s, i }))
    .sort((a, b) => (a.score - b.score) || (a.i - b.i))
    .map((s) => s.app);
}
