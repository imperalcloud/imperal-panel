import { NextRequest, NextResponse } from 'next/server';
import mysql from 'mysql2/promise';
import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import { formatUploadError } from '@/components/declarative/components/formatUploadError';
import { casesApiUrl } from "@/lib/endpoints";

/**
 * Sharelock bulk-evidence proxy (2026-06-12).
 *
 * The browser streams ONE file per request here; this route forwards it,
 * UNBUFFERED, to the Cases API `/cases/{id}/evidence` endpoint which writes it
 * straight into the agency's Nextcloud WebDAV (the canonical census store).
 *
 * Why a proxy: the Cases API key (x-api-key) and the agency binding MUST stay
 * server-side. The browser never sees the key; the agency is resolved from the
 * caller's active Sharelock unlock record (not client-supplied), so a user can
 * only upload into their own agency's cases.
 *
 * The Next.js App-Router runtime streams `req.body` (a ReadableStream) directly
 * into the upstream fetch with `duplex: 'half'`, so a multi-GB file never lands
 * in this process's memory, it flows through.
 *
 * Errors (2026-06-13): the upstream may return a Pydantic 422 whose body is an
 * ARRAY OF OBJECTS. We NEVER pass that through verbatim, it is reduced to a
 * flat `{ error: "<string>" }` so the client always receives a renderable
 * string (rendering the raw array crashed the panel via React #31).
 */
export const runtime = 'nodejs';
export const maxDuration = 600; // up to 10 min for very large single files


function casesKey(): string {
  const k = process.env.SHARELOCK_API_KEY;
  if (!k) throw new Error('SHARELOCK_API_KEY env var is required');
  return k;
}

interface Unlock {
  cases_user_id: number;
  agency_id: string;
  expired: boolean;
}

async function activeUnlock(imperalId: string): Promise<Unlock | null> {
  let pool: mysql.Pool | null = null;
  try {
    pool = mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1',
      port: parseInt(process.env.DB_PORT || '3306'),
      database: process.env.DB_NAME || 'imperal',
      user: process.env.DB_USER || 'imperal',
      password: process.env.DB_PASS || '',
      waitForConnections: true,
      connectionLimit: 1,
      charset: 'utf8mb4',
    });
    const [rows] = await pool.execute(
      `SELECT cases_user_id, agency_id,
              (unlocked_until <= UTC_TIMESTAMP()) AS expired
         FROM sharelock_unlocks WHERE imperal_id = ? LIMIT 1`,
      [imperalId]
    ) as any[];
    const r = rows[0];
    if (!r) return null;
    return {
      cases_user_id: r.cases_user_id,
      agency_id: r.agency_id || 'default',
      expired: Boolean(r.expired),
    };
  } finally {
    await pool?.end().catch(() => {});
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ caseId: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });
  const imperalId = await getImperalId(session);
  if (!imperalId) return NextResponse.json({ error: 'No Imperal identity' }, { status: 403 });

  const unlock = await activeUnlock(imperalId);
  if (!unlock) return NextResponse.json({ error: 'Sharelock not unlocked' }, { status: 403 });
  if (unlock.expired) return NextResponse.json({ error: 'Sharelock session expired, sign in again' }, { status: 403 });

  const { caseId } = await ctx.params;
  const cid = parseInt(caseId, 10);
  if (!Number.isFinite(cid) || cid < 1) {
    return NextResponse.json({ error: 'Invalid case id' }, { status: 400 });
  }

  if (!req.body) return NextResponse.json({ error: 'Empty body' }, { status: 400 });

  // A request that is not multipart/form-data (or has lost its boundary) would
  // fail validation downstream with an opaque 422, fail fast with a clear
  // message and DO NOT forward a boundary-less content-type.
  const contentType = req.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return NextResponse.json({ error: 'Expected a multipart/form-data file upload' }, { status: 400 });
  }

  // Stream the multipart body straight through to the Cases API. The agency
  // header is server-resolved from the unlock record: NEVER client-supplied.
  let upstream: Response;
  try {
    upstream = await fetch(`${casesApiUrl()}/cases/${cid}/evidence`, {
      method: 'POST',
      headers: {
        'x-api-key': casesKey(),
        'X-Imperal-Agency-ID': unlock.agency_id,
        'content-type': contentType,
      },
      body: req.body,
      // @ts-expect-error: Node fetch needs duplex for a streaming request body
      duplex: 'half',
    });
  } catch (e: any) {
    return NextResponse.json({ error: `Upload transport failed: ${e?.message || e}` }, { status: 502 });
  }

  const text = await upstream.text();
  let payload: unknown;
  try { payload = text ? JSON.parse(text) : {}; } catch { payload = { error: text }; }

  // On failure, ALWAYS hand the client a flat string error, never a raw
  // Pydantic detail array (that is what crashed the panel).
  if (!upstream.ok) {
    return NextResponse.json(
      { error: formatUploadError(payload, upstream.status) },
      { status: upstream.status }
    );
  }
  return NextResponse.json(payload, { status: upstream.status });
}
