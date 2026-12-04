import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { clearNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

/**
 * POST /api/notifications/seen
 * Marks ALL of the session user's notifications read by clearing their list.
 * The user is derived from the session, a user can only clear their own.
 */
export async function POST() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const imperalId =
    (session as any).imperal_id || (session as any).user_id || "";

  await clearNotifications(imperalId);
  return NextResponse.json({ ok: true });
}
