import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/session'
import { gwFetch } from '@/lib/auth-gateway'
import { getImperalId } from '@/lib/resolve-user'

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const body = await req.json()
  if (!body.app_id) return NextResponse.json({ error: 'app_id required' }, { status: 400 })

  const userId = await getImperalId(session)
  if (!userId) return NextResponse.json({ error: 'User not found in platform' }, { status: 404 })

  console.log(`[me/extensions/disable] POST userId=${userId} app_id=${body.app_id}`)

  const resp = await gwFetch(`/v1/users/${userId}/extensions/disable`, {
    method: 'POST',
    body: JSON.stringify({ app_id: body.app_id }),
  })

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ detail: 'Backend error' }))
    console.error(`[me/extensions/disable] POST failed:`, resp.status, err)
    return NextResponse.json(err, { status: resp.status })
  }

  try { return NextResponse.json(await resp.json()) }
  catch { return NextResponse.json({ status: 'disabled' }) }
}

export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const appId = new URL(req.url).searchParams.get('app_id')
  if (!appId) return NextResponse.json({ error: 'app_id required' }, { status: 400 })

  const userId = await getImperalId(session)
  if (!userId) return NextResponse.json({ error: 'User not found in platform' }, { status: 404 })

  console.log(`[me/extensions/disable] DELETE userId=${userId} app_id=${appId}`)

  const resp = await gwFetch(`/v1/users/${userId}/extensions/disable/${appId}`, {
    method: 'DELETE',
  })

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ detail: 'Backend error' }))
    console.error(`[me/extensions/disable] DELETE failed:`, resp.status, err)
    return NextResponse.json(err, { status: resp.status })
  }

  try { return NextResponse.json(await resp.json()) }
  catch { return NextResponse.json({ status: 'enabled' }) }
}
