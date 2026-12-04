import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const SVC = process.env.IMPERAL_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

/**
 * GET /api/extensions/[extId]/config
 *
 * Returns config.ui (panel layout, refresh strategy) from Auth gatewayUrl() config store.
 * Used by ExtensionPage to build ShellConfig dynamically instead of hardcoded CONFIGS.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ extId: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json(null, { status: 401 });

  const { extId } = await params;

  try {
    const res = await fetch(
      `${gatewayUrl()}/v1/internal/config/app/${encodeURIComponent(extId)}?tenant_id=default&app_id=${encodeURIComponent(extId)}`,
      { headers: { 'X-Service-Token': SVC }, cache: 'no-store' },
    );
    if (!res.ok) return NextResponse.json(null);

    const data = await res.json();
    const ui = data?.config?.ui;
    return NextResponse.json(ui || null);
  } catch {
    return NextResponse.json(null);
  }
}
