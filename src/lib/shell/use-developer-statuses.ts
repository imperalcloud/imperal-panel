'use client';

import { useEffect, useState } from 'react';

/**
 * The caller's own developer-registry statuses, as `{ [app_id]: status }`.
 *
 * WHY A SEPARATE FETCH. An installed tile has to distinguish three things:
 * the platform's own apps, apps installed from the Marketplace, and apps the
 * user is BUILDING that have never been published. Only the first is
 * answerable from the extensions payload (`system`); the registry status is
 * simply not in it -- measured on the live account, that record carries
 * app_id, name, system, category, author, tools, ui and version, and nothing
 * about publication at all.
 *
 * It must NOT be inferred from the Marketplace catalog ("installed but not
 * listed, therefore unpublished"): the catalog loads asynchronously and is
 * empty for the first moments the launchpad is open, so that rule would flash
 * "Unpublished" across every app the user owns. A badge that lies for one
 * render is worse than no badge.
 *
 * Fetched ONCE per open, never on keystroke: publication status does not
 * change while someone types. Failure is silent by design -- an empty map
 * degrades every tile to a plain "Installed", which is true for the vast
 * majority of users, who have no developer profile at all.
 */
export function useDeveloperStatuses(enabled: boolean) {
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled || loaded) return;
    let alive = true;

    fetch('/api/me/developer-apps', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { statuses: {} }))
      .then((d) => {
        if (!alive) return;
        setStatuses(d?.statuses && typeof d.statuses === 'object' ? d.statuses : {});
        setLoaded(true);
      })
      .catch(() => {
        // A launcher opens regardless of what the registry is doing.
        if (alive) setLoaded(true);
      });

    return () => { alive = false; };
  }, [enabled, loaded]);

  return statuses;
}
