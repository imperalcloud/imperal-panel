import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { getImperalId } from "@/lib/resolve-user";
import { gwFetch } from "@/lib/auth-gateway";

export const dynamic = "force-dynamic";

async function actAs(): Promise<string | null> {
  const session = await getSession();
  if (!session) return null;
  return (await getImperalId(session)) || session.uid;
}

/**
 * PUT /api/extensions/[extId]/secrets/[name]  body: {"value": "..."}
 * DELETE /api/extensions/[extId]/secrets/[name]
 *
 * Both proxy to auth-gw with service token + X-Acting-User. The Panel
 * server NEVER sees plaintext other than passing the body through to
 * auth-gw which encrypts via Vault transit. Browser-side: input type=password
 * + state reset on submit (SecretManagerCard).
 */
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ extId: string; name: string }> },
) {
  const acting = await actAs();
  if (!acting) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { extId, name } = await params;
  const body = await req.text();

  const res = await gwFetch(
    `/v1/secrets/${encodeURIComponent(extId)}/${encodeURIComponent(name)}`,
    { method: "PUT", body },
    acting,
  );
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
  });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ extId: string; name: string }> },
) {
  const acting = await actAs();
  if (!acting) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { extId, name } = await params;
  const res = await gwFetch(
    `/v1/secrets/${encodeURIComponent(extId)}/${encodeURIComponent(name)}`,
    { method: "DELETE" },
    acting,
  );
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("content-type") || "application/json" },
  });
}
