import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { gwGet, GatewayTimeoutError } from '@/lib/auth-gateway'
import { getImperalId } from '@/lib/resolve-user'

// Local fallback in-memory cache with stale-while-revalidate for extensions
const _userExtCache = new Map<string, { data: any; ts: number }>()
const STALE_TTL_MS = 600_000 // 10 minutes stale tolerance

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  const userId = await getImperalId(session)
  if (!userId) return NextResponse.json({ error: 'User not found in platform' }, { status: 404 })

  try {
    const data = await gwGet(`/v1/users/${userId}/extensions`)
    const payload = data || { extensions: [] }
    _userExtCache.set(userId, { data: payload, ts: Date.now() })
    return NextResponse.json(payload)
  } catch (err: any) {
    const cached = _userExtCache.get(userId)
    if (cached && (Date.now() - cached.ts) < STALE_TTL_MS) {
      console.warn(`[api/me/extensions] gwGet error (${err?.message || err}), serving stale cache for ${userId}`)
      return NextResponse.json(cached.data, {
        headers: { 'X-Cache-Fallback': 'stale' }
      })
    }
    if (err instanceof GatewayTimeoutError || err?.name === 'GatewayTimeoutError') {
      console.error(`[api/me/extensions] Gateway timeout for user ${userId}:`, err.message)
      if (cached) {
        return NextResponse.json(cached.data, { headers: { 'X-Cache-Fallback': 'stale-timeout' } })
      }
      return NextResponse.json({ extensions: [] }, { status: 200, headers: { 'X-Cache-Fallback': 'empty-timeout' } })
    }
    console.error(`[api/me/extensions] Unexpected error for user ${userId}:`, err)
    if (cached) {
      return NextResponse.json(cached.data, { headers: { 'X-Cache-Fallback': 'stale-error' } })
    }
    return NextResponse.json({ extensions: [] }, { status: 200, headers: { 'X-Cache-Fallback': 'empty-error' } })
  }
}
