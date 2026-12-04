import { gatewayUrl } from "@/lib/endpoints";
// Server-side extension panel-config fetch (shared by the /config API route
// AND the ext/[extId] server page). SSR-ing the panel LAYOUT here means the
// shell structure (which panels exist left/right/center) arrives WITH the
// navigation request instead of a separate client round-trip, so switching
// apps renders the layout immediately, then dynamic panel data fills in.
const SVC = process.env.IMPERAL_SERVICE_TOKEN || '';

export interface ExtSlotConfig {
  panel_id: string;
  title: string;
  icon: string;
  default_width?: number;
  min_width?: number;
  max_width?: number;
  center_overlay?: boolean;
}

export interface ExtConfigUI {
  panels?: {
    left?: ExtSlotConfig;
    right?: ExtSlotConfig;
    center?: ExtSlotConfig;
  };
  refresh?: string;
}

export async function getExtConfigUI(extId: string): Promise<ExtConfigUI | null> {
  if (!extId) return null;
  try {
    const res = await fetch(
      `${gatewayUrl()}/v1/internal/config/app/${encodeURIComponent(extId)}?tenant_id=default&app_id=${encodeURIComponent(extId)}`,
      { headers: { 'X-Service-Token': SVC }, cache: 'no-store' },
    );
    if (!res.ok) return null;
    const data = await res.json();
    return (data?.config?.ui as ExtConfigUI) || null;
  } catch {
    return null;
  }
}
