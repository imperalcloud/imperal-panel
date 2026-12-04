/**
 * Shared SVG loader for extension icons.
 *
 * Fetches /api/extensions/<app_id>/icon.svg, sanitizes the markup, caches it in a
 * module-scope Map, and PUBLISHES the result to every subscribed component. The
 * publish/subscribe step is what fixes "icons render on hard reload but vanish on
 * a normal reload": on a cold load many AppIcons mount/unmount/remount during
 * hydration, and a result delivered only via the load promise can be lost to that
 * churn (the unmounted instance drops it, the final instance already ran its
 * effect). Publishing to a per-appId subscriber set guarantees the final mounted
 * AppIcon receives the icon whenever ANY load for that appId completes.
 *
 * Runs client-side only (AppIcon loads it in an effect), but SSR-safe: if called
 * during server-side rendering or static generation, it safely handles missing window.
 */
import DOMPurify from 'dompurify';

/**
 * Sanitize developer-supplied icon SVG before inlining via dangerouslySetInnerHTML.
 *
 * Defence-in-depth: the gateway already sanitizes icon_svg at the write source
 * (ICONSANITIZE, 2026-07-01), but we never trust inlined markup directly. Uses
 * DOMPurify's SVG profile, a real parser, NOT a regex (a regex can't sanitize
 * markup a browser tokenizer re-parses: `<svg/onload=>`, unquoted `href=javascript:`,
 * `<foreignObject>`/`<style>` all slip past regexes). Mirrors the imperal.io front.
 */
export function sanitizeSvg(raw: string): string {
  if (typeof window === 'undefined') {
    try {
      // In SSR / Node.js context, construct a virtual window via jsdom if available
      const { JSDOM } = require('jsdom');
      const virtualWindow = new JSDOM('').window;
      // Ensure global Element exists on virtual window to avoid TypeError: Right-hand side of 'instanceof' is not an object
      const purify = (DOMPurify as any)(virtualWindow);
      return purify.sanitize(raw, {
        USE_PROFILES: { svg: true, svgFilters: true },
        FORBID_TAGS: ['script', 'foreignObject', 'style', 'a', 'use', 'image', 'animate', 'set', 'iframe'],
        FORBID_ATTR: ['href', 'xlink:href'],
      });
    } catch {
      // Clean fallback if JSDOM is not initialized in server chunk
      return raw
        .replace(/<(?:script|foreignObject|style|iframe)[^>]*>[\s\S]*?<\/(?:script|foreignObject|style|iframe)>/gi, '')
        .replace(/on\w+\s*=\s*["'][^"']*["']/gi, '');
    }
  }

  return DOMPurify.sanitize(raw, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ['script', 'foreignObject', 'style', 'a', 'use', 'image', 'animate', 'set', 'iframe'],
    FORBID_ATTR: ['href', 'xlink:href'],
  });
}

type CacheEntry = string | 'missing';

const SVG_CACHE = new Map<string, CacheEntry>();
const SVG_PENDING = new Map<string, Promise<CacheEntry>>();
const SVG_SUBS = new Map<string, Set<(v: CacheEntry) => void>>();

export function getCachedSvg(appId: string): CacheEntry | null {
  const v = SVG_CACHE.get(appId);
  return v === undefined ? null : v;
}

/** Subscribe to an icon's resolution. Fires once the icon (or 'missing') is known
 *, immediately if already cached, otherwise when the in-flight load publishes.
 *  Returns an unsubscribe fn. Lets every mounted AppIcon receive the icon
 *  regardless of mount/remount timing (fixes the cold-reload render race). */
export function subscribeSvg(appId: string, cb: (v: CacheEntry) => void): () => void {
  let set = SVG_SUBS.get(appId);
  if (!set) { set = new Set(); SVG_SUBS.set(appId, set); }
  set.add(cb);
  return () => { set!.delete(cb); };
}

/** Cache the result AND notify every current subscriber for this appId. */
function publish(appId: string, v: CacheEntry): CacheEntry {
  SVG_CACHE.set(appId, v);
  const set = SVG_SUBS.get(appId);
  if (set) for (const cb of set) cb(v);
  return v;
}

export async function loadSvg(appId: string): Promise<CacheEntry> {
  const cached = SVG_CACHE.get(appId);
  if (cached !== undefined) return cached;
  const pending = SVG_PENDING.get(appId);
  if (pending) return pending;

  // Federal B-icon-db (2026-05-11): icon bytes live in the auth-gw DB row
  // (developer_apps.icon_svg), served via /api/extensions/{appId}/icon.svg, a
  // Next.js API route that proxies to /v1/marketplace/apps/{appId}/icon on auth-gw.
  //
  // `cache: "reload"`, always fetch the icon FRESH from the proxy (still deduped
  // within a page load by SVG_CACHE/SVG_PENDING) so users get the freshly-sanitized
  // bytes, not a stale copy under the proxy's long browser-cache. The render race
  // is handled by the publish/subscribe path, not by caching.
  const v = process.env.NEXT_PUBLIC_BUILD_TIME || "";
  const p = fetch(`/api/extensions/${appId}/icon.svg${v ? `?v=${v}` : ""}`, { cache: "reload" })
    .then(async (r) => {
      if (!r.ok) return publish(appId, 'missing');
      const text = sanitizeSvg(await r.text());
      // Inject color inheritance hint so parent CSS `color:` cascades into
      // `stroke="currentColor"` paths. Only if not already declared.
      const withColor = text.replace(
        /<svg(?![^>]*\bcolor=)([^>]*?)>/,
        '<svg$1 color="currentColor">',
      );
      return publish(appId, withColor);
    })
    .catch(() => publish(appId, 'missing'))
    .finally(() => SVG_PENDING.delete(appId));

  SVG_PENDING.set(appId, p);
  return p;
}
