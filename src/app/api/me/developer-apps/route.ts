import { NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { gwGet } from '@/lib/auth-gateway'
import { getImperalId } from '@/lib/resolve-user'

/**
 * GET /api/me/developer-apps
 *
 * The caller's OWN developer registry, reduced to what the shell needs:
 * `{ [app_id]: status }`.
 *
 * WHY THIS EXISTS. The launchpad has to tell three states apart on an
 * installed tile: a platform app, an ordinary installed app, and one the user
 * is still building that has never reached the Marketplace. The first two are
 * answerable from /v1/users/{id}/extensions, which carries `system`. The
 * third is not -- measured on the live account (2026-08-23) that payload
 * exposes app_id, name, system, category, author, tools, ui and version, with
 * no status, source or owner field anywhere in it.
 *
 * The tempting shortcut -- "installed but absent from the Marketplace catalog,
 * therefore unpublished" -- is a guess, and a dangerous one: the catalog
 * arrives asynchronously and is EMPTY for the first moments after the
 * launchpad opens, so that rule would flash "Unpublished" onto every app the
 * user owns. A status badge that lies for one render is worse than no badge.
 *
 * The developer registry is authoritative instead: `status` is a first-class
 * column there (draft / pending_review / active / suspended). Scoped to the
 * caller by construction -- the gateway is asked only for THIS user's apps,
 * so nobody else's drafts can come back.
 */

interface DevApp {
  app_id?: string
  status?: string
}

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const userId = await getImperalId(session)
  // Having no developer profile is the NORMAL case, not an error: answer with
  // an empty map and every tile simply reads "Installed".
  if (!userId) return NextResponse.json({ statuses: {} })

  try {
    const data = await gwGet(`/v1/developer/apps?user_id=${encodeURIComponent(userId)}`)
    const list: DevApp[] = Array.isArray(data)
      ? (data as DevApp[])
      : ((data as { apps?: DevApp[] })?.apps ?? [])

    const statuses: Record<string, string> = {}
    for (const app of list) {
      if (app?.app_id && typeof app.status === 'string') statuses[app.app_id] = app.status
    }
    return NextResponse.json({ statuses })
  } catch {
    // A launcher must open even when the registry is unreachable. Degrading to
    // "no developer apps known" costs one badge; failing would cost the tab.
    return NextResponse.json({ statuses: {} })
  }
}
