import { gwGet } from './auth-gateway'
import type { SessionUser } from './session'

/**
 * Get the imperal_id for a session user.
 * If session already has a valid imperal_id, return it.
 * Otherwise, resolve from Auth Gateway by email.
 */
export async function getImperalId(session: SessionUser): Promise<string | null> {
  // Already have valid imperal_id
  if (session.imperal_id && session.imperal_id.startsWith('imp_')) {
    return session.imperal_id
  }

  // Resolve by email from Auth Gateway
  if (!session.email) return null
  try {
    const data = await gwGet(`/v1/users?search=${encodeURIComponent(session.email)}&limit=1`)
    if (data?.items?.length > 0) {
      return data.items[0].imperal_id || null
    }
  } catch {}
  return null
}
