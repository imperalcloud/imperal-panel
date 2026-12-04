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
  // The gateway's search matches substrings of the email and of the id, so the first hit can be ANOTHER
  // user (a@x.com finds aa@x.com). Only an exact, case-insensitive email match is this session's user.
  const email = session.email.trim().toLowerCase()
  try {
    const data = await gwGet(`/v1/users?search=${encodeURIComponent(session.email)}&limit=20`)
    const items: Array<{ email?: string; imperal_id?: string }> = Array.isArray(data?.items) ? data.items : []
    const own = items.find((u) => String(u?.email || '').trim().toLowerCase() === email)
    return own?.imperal_id || null
  } catch {}
  return null
}
