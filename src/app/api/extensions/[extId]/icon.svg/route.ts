/**
 * GET /api/extensions/[extId]/icon.svg
 *
 * Federal B-icon-db (2026-05-11 + ETag-proxy 2026-05-12): proxies to auth-gw
 * which reads the icon bytes from `developer_apps.icon_svg`. Single source of
 * authority lives in the DB row alongside the extension, no filesystem sync
 * between hosts.
 *
 * Forwards `If-None-Match` upstream + propagates the `ETag` back so browsers
 * get conditional revalidation: a fresh deploy of icon.svg invalidates the
 * cached ETag and the next render fetches the new bytes immediately. Without
 * this, the 5-min max-age on auth-gw was stale-icon window.
 */
import { NextRequest } from 'next/server';
import { gatewayUrl } from "@/lib/endpoints";


export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ extId: string }> },
) {
  const { extId } = await params;
  // Defence in depth: extId comes from URL, restrict to the same shape
  // the backend accepts for app_id (lowercase alnum + hyphen, ≤64).
  if (!/^[a-z0-9-]{1,64}$/.test(extId)) {
    return new Response('Bad app_id', { status: 400 });
  }

  // Forward If-None-Match so upstream auth-gw can return 304.
  const ifNoneMatch = req.headers.get('if-none-match') || '';
  const upstreamHeaders: Record<string, string> = {};
  if (ifNoneMatch) upstreamHeaders['if-none-match'] = ifNoneMatch;

  let upstream: Response;
  try {
    upstream = await fetch(
      `${gatewayUrl()}/v1/marketplace/apps/${extId}/icon`,
      { cache: 'no-store', headers: upstreamHeaders },
    );
  } catch {
    return new Response('Upstream unreachable', { status: 502 });
  }

  // 304 Not Modified, pass through without body so the browser uses its
  // HTTP cache. ETag header is required on 304 per RFC 7232.
  if (upstream.status === 304) {
    const headers: Record<string, string> = {
      'Cache-Control':
        upstream.headers.get('Cache-Control') ||
        'public, max-age=300, must-revalidate',
    };
    const etag = upstream.headers.get('ETag');
    if (etag) headers['ETag'] = etag;
    return new Response(null, { status: 304, headers });
  }

  if (upstream.status === 404) {
    return new Response('No icon for this app', { status: 404 });
  }
  if (!upstream.ok) {
    return new Response('Upstream error', { status: 502 });
  }

  const svg = await upstream.text();
  const headers: Record<string, string> = {
    'Content-Type': 'image/svg+xml',
    'Cache-Control':
      upstream.headers.get('Cache-Control') ||
      'public, max-age=300, must-revalidate',
  };
  // Propagate the ETag so subsequent fetches can revalidate.
  const etag = upstream.headers.get('ETag');
  if (etag) headers['ETag'] = etag;

  return new Response(svg, { status: 200, headers });
}
