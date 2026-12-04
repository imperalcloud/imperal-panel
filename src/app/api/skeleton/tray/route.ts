import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import { gatewayUrl } from "@/lib/endpoints";

const SVC = process.env.IMPERAL_SERVICE_TOKEN || '';

const BADGE_SOURCES: Record<string, {
  section: string;
  field: string;
  color_fn: (v: number) => string;
}> = {
  mail:        { section: 'inbox_cache',       field: 'unread_count', color_fn: (v) => v > 0 ? 'red'   : 'gray' },
  notes:       { section: 'notes_stats',       field: 'total_notes',  color_fn: ()  => 'blue'                   },
  automations: { section: 'automations_stats', field: 'active',       color_fn: (v) => v > 0 ? 'green' : 'gray' },
  tasks:       { section: 'tasks_stats',       field: 'pending',      color_fn: (v) => v > 0 ? 'amber' : 'gray' },
};

const ICONS: Record<string, string> = {
  mail:        'Mail',
  notes:       'StickyNote',
  automations: 'Bot',
  tasks:       'CheckSquare',
  admin:       'Shield',
};

interface TrayExtensionResult {
  appId:  string;
  icon:   string;
  badge:  { type: string; props: { value: number; color: string } };
  panel:  null;
}

/**
 * GET /api/placeholder/tray
 *
 * Returns badge data for each extension the user has access to.
 * Reads raw numbers from placeholder cache, does NOT use _ui fields.
 * Zero-value badges are omitted (no noise when counts are empty).
 */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ extensions: [] });
  const userId = (await getImperalId(session)) || session.uid;

  try {
    // Fetch user's accessible extensions
    const extRes = await fetch(`${gatewayUrl()}/v1/users/${userId}/extensions`, {
      headers: { 'X-Service-Token': SVC },
      cache: 'no-store',
    });
    if (!extRes.ok) return NextResponse.json({ extensions: [] });

    const apps: Array<{ app_id: string; has_access: boolean }> =
      ((await extRes.json())?.extensions || []).filter((e: { has_access: boolean }) => e.has_access);

    // Fetch badge data for each extension that has a badge source
    const results = await Promise.allSettled(
      apps.map(async (app): Promise<TrayExtensionResult | null> => {
        const cfg = BADGE_SOURCES[app.app_id];
        if (!cfg) return null;

        const res = await fetch(
          `${gatewayUrl()}/v1/internal/skeleton/${app.app_id}/${userId}/${cfg.section}`,
          { headers: { 'X-Service-Token': SVC }, cache: 'no-store' },
        );
        if (!res.ok) return null;
        const skeleton = await res.json();
        const data: unknown = skeleton?.data ?? skeleton;

        let value = 0;

        if (typeof data === 'object' && data !== null) {
          const dataObj = data as Record<string, unknown>;

          if (typeof dataObj[cfg.field] === 'number') {
            // Direct field
            value = dataObj[cfg.field] as number;
          } else if (
            typeof dataObj.response === 'object' &&
            dataObj.response !== null &&
            typeof (dataObj.response as Record<string, unknown>)[cfg.field] === 'number'
          ) {
            // Wrapped in { response: { ... } }
            value = (dataObj.response as Record<string, unknown>)[cfg.field] as number;
          } else if (app.app_id === 'tasks') {
            const pending = dataObj.pending ?? dataObj.pending_count ?? dataObj.active ?? dataObj.total_pending;
            if (typeof pending === 'number') value = pending;
            else if (Array.isArray(dataObj.tasks)) value = dataObj.tasks.filter((t: any) => !t.done).length;
          } else if (app.app_id === 'mail') {
            // Mail: sum unread_count across all per-account entries
            for (const acctData of Object.values(dataObj)) {
              if (typeof acctData === 'object' && acctData !== null) {
                const unread = (acctData as Record<string, unknown>).unread_count;
                if (typeof unread === 'number') value += unread;
              }
            }
          }
        }

        if (value === 0) return null; // No badge when count is zero

        return {
          appId:  app.app_id,
          icon:   ICONS[app.app_id] || 'Circle',
          badge:  { type: 'Badge', props: { value, color: cfg.color_fn(value) } },
          panel:  null,
        };
      }),
    );

    const extensions: TrayExtensionResult[] = results
      .filter((r): r is PromiseFulfilledResult<TrayExtensionResult> =>
        r.status === 'fulfilled' && r.value !== null,
      )
      .map(r => r.value);

    return NextResponse.json({ extensions });
  } catch {
    return NextResponse.json({ extensions: [] });
  }
}
