import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getImperalId } from "@/lib/resolve-user";
import { gwFetch } from "@/lib/auth-gateway";

export const dynamic = "force-dynamic";

/**
 * GET /api/extensions/[extId]/secrets
 *
 * Returns list of declared secrets for this ext with is_set + last_accessed_at.
 * Proxies to auth-gw /v1/secrets/{extId} with service token + X-Acting-User
 * (acts as Panel-session user = actor_kind='user').
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ extId: string }> },
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { extId } = await params;
  const imperalId = (await getImperalId(session)) || session.uid;

  const res = await gwFetch(
    `/v1/secrets/${encodeURIComponent(extId)}`,
    { method: "GET" },
    imperalId,
  );
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
  });
}
