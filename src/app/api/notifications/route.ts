import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { readNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

/**
 * GET /api/notifications
 * Returns the session user's OWN push notifications, newest-first, capped 50.
 * The user is derived from the session, never from a query param.
 * Never 500s: an unauthenticated or empty user yields { items: [], count: 0 }.
 */
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ items: [], count: 0 }, { status: 401 });
  }

  const imperalId =
    (session as any).imperal_id || (session as any).user_id || "";

  const items = await readNotifications(imperalId);
  return NextResponse.json({ items, count: items.length });
}
