/**
 * Server-side helper: resolve the authenticated user's agency with theme.
 *
 * Used by:
 *   - `app/layout.tsx` to inject the agency theme into the SSR tree at the
 *     <ThemeRoot> boundary.
 *   - `app/api/me/agency/route.ts` to expose the agency to browser-side
 *     code (logo, settings), the API route wraps this helper.
 *
 * Both call the Auth Gateway with a service token rather than the user's
 * JWT. `/v1/agencies/me` would need the JWT; we use the service-token path
 * (`/v1/users/{id}` → `/v1/agencies/{agency_id}`) so the Panel's internal
 * services can resolve an agency without forwarding user credentials.
 */
import { gwGet } from '@/lib/auth-gateway';
import type { AgencyTheme } from '@/lib/theme/types';

export interface AgencyInfo {
  agency_id: string;
  display_name: string;
  domain: string | null;
  settings: Record<string, unknown> | null;
  theme: AgencyTheme | null;
  _fallback: boolean;
}

export const FALLBACK_AGENCY: AgencyInfo = {
  agency_id: 'default',
  display_name: 'Default Agency',
  domain: null,
  settings: {
    logo_url: '/imperal-logo.svg',
    compliance_tier: 'standard',
  },
  theme: null,
  _fallback: true,
};

export async function getAgencyForUser(imperalId: string | null | undefined): Promise<AgencyInfo> {
  if (!imperalId) return FALLBACK_AGENCY;

  const user = await gwGet(`/v1/users/${imperalId}`);
  const agencyId: string | null =
    user && typeof user === 'object' ? ((user as { agency_id?: string }).agency_id ?? null) : null;
  if (!agencyId) return FALLBACK_AGENCY;

  const agency = await gwGet(`/v1/agencies/${agencyId}`);
  if (!agency || typeof agency !== 'object') {
    return { ...FALLBACK_AGENCY, agency_id: agencyId, display_name: agencyId };
  }

  const a = agency as {
    agency_id: string;
    display_name: string;
    domain: string | null;
    settings: Record<string, unknown> | null;
    theme: AgencyTheme | null;
  };

  const settings: Record<string, unknown> =
    a.settings && typeof a.settings === 'object' ? { ...a.settings } : {};
  if (!settings.logo_url) settings.logo_url = '/imperal-logo.svg';

  return {
    agency_id: a.agency_id,
    display_name: a.display_name,
    domain: a.domain ?? null,
    settings,
    theme: a.theme ?? null,
    _fallback: false,
  };
}

/**
 * Fetch only the theme of a specific agency.
 * Used by `resolveAgencyForRender` to implement the theme-override flow
 * (and nothing else, full agency resolution still goes through
 * `getAgencyForUser`).
 *
 * @returns the agency's theme, or null if the agency is missing / malformed
 *   / Auth GW errored.
 */
export async function getAgencyTheme(agencyId: string): Promise<AgencyTheme | null> {
  const agency = await gwGet(`/v1/agencies/${agencyId}`);
  if (!agency || typeof agency !== 'object') return null;
  const a = agency as { theme?: AgencyTheme | null };
  return a.theme ?? null;
}

/**
 * Resolve the agency used for SSR rendering, honouring an optional
 * visual theme override driven by the `imp_agency_override` cookie.
 *
 * The override is ACTIVE only when BOTH:
 *   1. `IMPERAL_ALLOW_THEME_OVERRIDE=true` is set in the process env.
 *   2. `overrideAgencyId` resolves to an existing agency (via
 *      `getAgencyTheme`).
 *
 * When active, returns the user's real agency info with ONLY the `theme`
 * field swapped to the override agency's theme. All other fields
 * (display name, logo, settings) remain the user's own, so no sensitive
 * agency data leaks via the override mechanism.
 *
 * When inactive or the override fails, returns the user's real agency
 * unchanged, callers do not need a fallback path.
 */
export async function resolveAgencyForRender(
  imperalId: string | null | undefined,
  overrideAgencyId: string | null | undefined,
): Promise<AgencyInfo> {
  const userAgency = await getAgencyForUser(imperalId);

  const overrideEnabled = process.env.IMPERAL_ALLOW_THEME_OVERRIDE === 'true';
  if (!overrideEnabled || !overrideAgencyId) return userAgency;

  const overrideTheme = await getAgencyTheme(overrideAgencyId);
  if (!overrideTheme) return userAgency;

  return { ...userAgency, theme: overrideTheme };
}
