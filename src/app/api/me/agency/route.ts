/**
 * GET /api/me/agency, return the authenticated user's agency record.
 *
 * Flow
 * ----
 * 1. Get the current session (Panel's httpOnly cookie).
 * 2. Delegate to the shared `getAgencyForUser` helper which looks the user
 *    up via `/v1/users/{imperal_id}` + `/v1/agencies/{agency_id}` with a
 *    service token.
 * 3. When the user has no agency_id yet (legacy), the helper returns the
 *    synthetic 'default' record.
 *
 * Response
 * --------
 * {
 *   agency_id:    string,
 *   display_name: string,
 *   domain:       string | null,
 *   settings:     { logo_url?: string, logo_dark_url?: string, ... } | null,
 *   theme:        AgencyTheme | null,  // design-tokens rollout 2026-04-19
 *   _fallback:    boolean,
 * }
 *
 * Errors
 * ------
 * 401  session missing/invalid.
 * 200  even when the user has no agency (synthetic 'default') so the Panel
 *      header never falls back to a hard-coded asset path on a transient 404.
 */
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { cookies } from 'next/headers';
import { resolveAgencyForRender } from '@/lib/auth/get-agency';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const userId = session.imperal_id || session.user_id;
  const cookieStore = await cookies();
  const overrideAgencyId = cookieStore.get('imp_agency_override')?.value ?? null;
  const agency = await resolveAgencyForRender(userId, overrideAgencyId);
  return NextResponse.json(agency);
}
