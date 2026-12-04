import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

/**
 * A user's running actions — proxied, never re-derived.
 *
 * WHAT THIS USED TO BE. This route opened its OWN Redis connection (host and
 * password inlined as literals), walked `imperal:tasks:user:*` by hand, and
 * applied its own staleness rule: anything running for more than 600s was
 * rewritten as `status='failed'`. That made the Panel a THIRD implementation
 * of "which tasks are alive", alongside the gateway and backend — and the
 * three had already drifted:
 *
 *   - the backend times a task out after 180s, or 45s without a heartbeat, and
 *     writes `status='timeout'` (deliberately distinct from an explicit
 *     failure);
 *   - the gateway used to evaluate on `status` alone and never timed anything out;
 *   - this file used 600s and wrote `'failed'`.
 *
 * So the tray spinner, the Ops room and the task cap could each believe
 * something different about the SAME task, and the Panel — a UI — was mutating
 * server-owned records in Redis to a status the backend never produces.
 *
 * WHAT IT IS NOW. One line of logic: ask the gateway, which reads through
 * `gateway active task reader` — the single reader that mirrors the backend's
 * thresholds from the same env vars. The Panel keeps no Redis credentials, no
 * key layout, and no opinion about liveness. The shape stays a bare array, so
 * `useOps` and the tray need no changes.
 */

const SERVICE_TOKEN = process.env.AUTH_GATEWAY_SERVICE_TOKEN || '';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const userId = String(
    (session as any).imperal_id || (session as any).uid || (session as any).user_id || '',
  );
  if (!userId) return NextResponse.json([]);

  try {
    const res = await fetch(
      `${gatewayUrl()}/v1/tasks/active?user_id=${encodeURIComponent(userId)}`,
      {
        headers: { 'X-Service-Token': SERVICE_TOKEN },
        cache: 'no-store',
      },
    );

    // A tray that reads "0 actions" because the gateway blinked is worse than
    // one that briefly shows nothing: both render empty, but only the first
    // looks authoritative. Callers already treat [] as "nothing running", and
    // the next poll (5s) corrects it.
    if (!res.ok) return NextResponse.json([]);

    const data = await res.json().catch(() => null);
    const tasks = Array.isArray(data) ? data : (data?.tasks ?? []);

    // Ordering is the gateway's (newest first, active ahead of the rest); the
    // host renders what it is given rather than re-sorting to its own taste.
    return NextResponse.json(tasks);
  } catch {
    return NextResponse.json([]);
  }
}
