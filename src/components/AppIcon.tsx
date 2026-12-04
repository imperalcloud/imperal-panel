'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { getCachedSvg, loadSvg, subscribeSvg } from '@/lib/svg-loader';

interface Props {
  appId: string;
  displayName?: string;   // a11y label only
  className?: string;     // wrapper sizing, e.g. "w-7 h-7 rounded-lg"
}

/**
 * The ONE icon renderer (shared icon renderer). Fetches the proxied SVG from
 * /api/extensions/{appId}/icon.svg (→ auth-gw single source), sanitized by
 * svg-loader, and inlines it. The endpoint is total, it returns the stored
 * icon or a server placeholder, so there is no client fallback/monogram.
 *
 * The icon is read from the svg-loader module cache via useSyncExternalStore, NOT
 * a local setState. This fixes "icons render on hard reload but vanish on a normal
 * reload": on a cold reload a plain post-mount setState was being lost for the
 * marketplace card subtree (concurrent render / hydration), leaving them blank
 * while the warm-cache sidebar rendered. useSyncExternalStore re-reads the store
 * snapshot whenever a load publishes, so the icon reliably appears once loaded.
 */
export default function AppIcon({ appId, displayName, className = 'w-6 h-6' }: Props) {
  const svg = useSyncExternalStore(
    (onStoreChange) => subscribeSvg(appId, onStoreChange),
    () => getCachedSvg(appId),   // client snapshot, null until loaded
    () => null,                  // server snapshot, server has no icon bytes
  );

  // Kick the (deduped) load when the icon isn't cached yet; the result reaches us
  // via the store subscription above, not via this promise.
  useEffect(() => {
    if (getCachedSvg(appId) === null) loadSvg(appId);
  }, [appId]);

  if (svg && svg !== 'missing') {
    return (
      <div
        role="img"
        aria-label={displayName || appId}
        className={`${className} inline-flex items-center justify-center [&_svg]:w-full [&_svg]:h-full`}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  }

  // Endpoint is total; 'missing' only on a true network error → neutral box.
  return <div className={className} aria-hidden="true" />;
}
