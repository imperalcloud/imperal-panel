import { gatewayUrl } from "@/lib/endpoints";
/**
 * Auth Gateway client for Panel API routes.
 * In-memory cache for GET requests (5s TTL).
 */
const SERVICE_TOKEN: string = (() => {
  const _v = process.env.AUTH_SERVICE_TOKEN;
  if (!_v) throw new Error('AUTH_SERVICE_TOKEN env var is required');
  return _v;
})();
const _cache = new Map<string, { data: any; expires: number }>();
const CACHE_TTL = 5000;

function getCached(key: string): any | null {
  const entry = _cache.get(key);
  if (entry && Date.now() < entry.expires) return entry.data;
  _cache.delete(key);
  return null;
}

function setCache(key: string, data: any): void {
  _cache.set(key, { data, expires: Date.now() + CACHE_TTL });
  if (_cache.size > 100) {
    const now = Date.now();
    for (const [k, v] of _cache) {
      if (now >= v.expires) _cache.delete(k);
    }
  }
}

// How long a page may wait on the gateway before we give up on it.
//
// Until now there was no limit at all. That is not a tuning oversight, it is
// the difference between a slow page and a DEAD one: with no deadline, one
// stuck upstream connection parks the request forever, the route never
// answers, and the browser sits on the previous screen with nothing to show
// -- which is exactly what "I clicked Conversations and nothing happened for a
// minute" is. A deadline converts an invisible hang into a visible, handled
// failure, which the UI can actually render.
//
// 12s is chosen to be far above a healthy call (the gateway answers this
// panel in ~0.2s) and far below human patience. Callers that are genuinely
// long-running (deploys, imports) pass their own signal and keep it.
const GW_TIMEOUT_MS = Number(process.env.AUTH_GATEWAY_TIMEOUT_MS || 12000);

export class GatewayTimeoutError extends Error {
  constructor(public path: string, public ms: number) {
    super(`gateway did not answer ${path} within ${ms}ms`);
    this.name = 'GatewayTimeoutError';
  }
}

export async function gwFetch(
  path: string,
  options: RequestInit = {},
  actingUser?: string,
): Promise<Response> {
  const headers: Record<string, string> = {
    'X-Service-Token': SERVICE_TOKEN,
    ...(options.headers as Record<string, string> || {}),
  };
  if (options.body) {
    headers['Content-Type'] = 'application/json';
  }
  if (actingUser) {
    headers['X-Acting-User'] = actingUser;
  }
  // A caller that already brought its own signal knows better than we do
  // (a deploy legitimately takes minutes); anything else gets the deadline.
  const signal = options.signal ?? AbortSignal.timeout(GW_TIMEOUT_MS);

  try {
    return await fetch(gatewayUrl() + path, {
      ...options,
      headers,
      signal,
      cache: 'no-store',
    });
  } catch (err) {
    // AbortSignal.timeout aborts with TimeoutError. Rethrow it as something
    // named, so a route handler can answer 504 instead of leaking a generic
    // fetch failure that reads like a bug in the panel.
    const e = err as { name?: string };
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') {
      if (!options.signal) throw new GatewayTimeoutError(path, GW_TIMEOUT_MS);
    }
    throw err;
  }
}

// The per-user extension list (`/v1/users/{id}/extensions`) drives the sidebar
// and the install/uninstall button. After a write the panel forces a re-fetch,
// so this path must never be served from the 5s micro-cache or it would
// resurrect the pre-write set. Match it regardless of any query string.
function isNoCachePath(path: string): boolean {
  return /^\/v1\/users\/[^/]+\/extensions(?:[/?]|$)/.test(path);
}

export async function gwGet(path: string, options: { noCache?: boolean } = {}) {
  const bypass = options.noCache || isNoCachePath(path);
  if (!bypass) {
    const cached = getCached(path);
    if (cached !== null) return cached;
  } else {
    // Forced refresh, drop any stale entry so a later read does not resurrect it.
    _cache.delete(path);
  }

  const res = await gwFetch(path);
  if (!res.ok) {
    console.error('[auth-gw] GET ' + path + ' failed:', res.status);
    return null;
  }
  const data = await res.json();
  if (!bypass) setCache(path, data);
  return data;
}

export async function gwPost(path: string, body: any) {
  return gwFetch(path, { method: 'POST', body: JSON.stringify(body) });
}

export async function gwPut(path: string, body: any) {
  return gwFetch(path, { method: 'PUT', body: JSON.stringify(body) });
}

export async function gwPatch(path: string, body: any) {
  return gwFetch(path, { method: 'PATCH', body: JSON.stringify(body) });
}

export async function gwDelete(path: string) {
  return gwFetch(path, { method: 'DELETE' });
}
