'use client'

import { useEvent } from '@/lib/use-events'
import { useRouter } from 'next/navigation'
import { useCallback, useRef } from 'react'

export function EventRefresher() {
  const router = useRouter()
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Debounce: multiple SSE events within 1500ms trigger only ONE refresh.
  // Increased from 500ms to reduce refresh storm during bursts.
  const refresh = useCallback(() => {
    if (timer.current) return
    timer.current = setTimeout(() => {
      timer.current = null
      router.refresh()
    }, 1500)
  }, [router])

  // NOTE: 'placeholder' and 'audit' intentionally omitted, placeholder fires ~every
  // 60s per worker (routine maintenance) and triggers a full RSC refetch that
  // causes visible UI flash. 'audit' is admin-only and low-impact. Components
  // that genuinely need placeholder/audit data should subscribe directly via
  // useEvent, not piggyback on router.refresh().
  useEvent('extension', refresh)
  useEvent('user', refresh)
  useEvent('role', refresh)
  useEvent('config', refresh)
  useEvent('catalog', refresh)
  useEvent('automation', refresh)
  useEvent('scope', refresh)

  return null
}
