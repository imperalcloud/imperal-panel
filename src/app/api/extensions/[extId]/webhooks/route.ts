import { NextRequest, NextResponse } from "next/server";
import { gwFetch } from "@/lib/auth-gateway";

export const dynamic = "force-dynamic";

/**
 * GET /api/extensions/[extId]/webhooks
 *
 * Returns the public list of declared @ext.webhook handlers for an
 * extension as [{path, method}]. Used by the Secrets page to render
 * OAuth-callback redirect-URI hints so users know what to paste into
 * Spotify / GitHub / Google developer consoles.
 *
 * Public, no auth needed. Proxies to auth-gw
 * /v1/marketplace/apps/{extId}/webhooks which strips secret_header
 * value and any other server-side authentication detail.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ extId: string }> },
) {
  const { extId } = await params;
  const res = await gwFetch(
    `/v1/marketplace/apps/${encodeURIComponent(extId)}/webhooks`,
    { method: "GET" },
  );
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
  });
}
