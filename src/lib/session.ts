// One prefix for every session key, written and read: the login and the SSO exchange write with it too.
export const SESSION_PREFIX = process.env.SESSION_REDIS_PREFIX || 'imperal:sess:';
import { cookies } from 'next/headers';
import { cache } from 'react';
import Redis from 'ioredis';
import { redisAuth } from '@/lib/redis';
import { gatewayUrl, redisHost } from "@/lib/endpoints";

const COOKIE = process.env.SESSION_COOKIE_NAME || '__sl_session';

let redis: Redis | null = null;

function getRedis(): Redis {
  if (!redis) {
    redis = new Redis({
      host: redisHost(),
      port: parseInt(process.env.REDIS_PORT || '6379'),
      ...redisAuth(),
      db: 0,
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      connectTimeout: 3000,
      enableReadyCheck: false,
    });
  }
  return redis;
}

export interface SessionUser {
  uid: string;
  user_id: string;          // Unified: always imperal_id (e.g., imp_usr_demo01)
  numeric_id: number;       // Legacy numeric ID (for cases API backward compat)
  imperal_id: string;       // Canonical ID
  platform: string;
  role: string;
  email: string;
  display_name: string;
  status: string;
  case_limit: number | null;
  tenant_id: string;
  attributes: Record<string, string>;
  scopes: string[];
  imperal_session_id?: string;
}

// In-memory session cache (TTL 5s), avoids redundant Redis lookups
// across concurrent API routes triggered by the same page load.
// GlobalNav fires 4 parallel fetches → without cache = 4 Redis lookups.
// With cache = 1 Redis lookup + 3 cache hits.
const sessionCache = new Map<string, { data: SessionUser | null; expires: number }>();
const SESSION_CACHE_TTL = 5000; // 5 seconds, short enough to stay fresh, long enough to batch

async function getSessionFromRedis(token: string): Promise<SessionUser | null> {
  // Check in-memory cache first
  const cached = sessionCache.get(token);
  if (cached && Date.now() < cached.expires) {
    return cached.data;
  }

  try {
    const r = getRedis();
    const raw = await r.get(`${SESSION_PREFIX}${token}`);
    if (!raw) {
      sessionCache.set(token, { data: null, expires: Date.now() + SESSION_CACHE_TTL });
      return null;
    }

    // Refresh TTL in background, don't block the response
    r.expire(`${SESSION_PREFIX}${token}`, 30 * 24 * 3600).catch(() => {});

    const data = JSON.parse(raw);

    // Normalize: imperal_id is canonical, only use if it looks valid (imp_usr_xxx)
    const imperal_id = (data.imperal_id && data.imperal_id.startsWith('imp_')) ? data.imperal_id : '';
    const numeric_id = typeof data.user_id === 'number' ? data.user_id : parseInt(data.user_id) || 0;

    const session: SessionUser = {
      ...data,
      user_id: imperal_id || String(data.user_id),
      numeric_id,
      imperal_id,
      tenant_id: data.tenant_id || 'default',
      attributes: data.attributes || {},
      scopes: data.scopes || ['*'],
    };

    sessionCache.set(token, { data: session, expires: Date.now() + SESSION_CACHE_TTL });

    // Background role sync, refresh role + attributes from Auth Gateway every 5 min.
    // Ensures role changes (by admin) are reflected without re-login.
    const ROLE_SYNC_INTERVAL = 300; // 5 minutes
    const lastSync = data._role_synced_at || 0;
    const now = Math.floor(Date.now() / 1000);
    if (imperal_id && now - lastSync > ROLE_SYNC_INTERVAL) {
      // Non-blocking, don't await, just fire and forget
      const gwUrl = gatewayUrl();
      const svcToken = process.env.IMPERAL_SERVICE_TOKEN || process.env.AUTH_SERVICE_TOKEN || '';
      if (svcToken) {
        fetch(`${gwUrl}/v1/users/${imperal_id}`, {
          headers: { 'X-Service-Token': svcToken },
          signal: AbortSignal.timeout(3000),
        }).then(async (resp) => {
          // deactivated session check (2026-10-10 audit): this sync used to
          // ignore is_active, so a deactivated user's session kept syncing its
          // role and serving pages (measured: one used 26h after the disable).
          // 404 (account gone) and is_active=false are definitive -> drop the
          // session. Any other non-ok status stays fail-open (transient blip).
          if (resp.status === 404) {
            r.del(`${SESSION_PREFIX}${token}`).catch(() => {});
            sessionCache.delete(token);
            return;
          }
          if (!resp.ok) return;
          const profile = await resp.json();
          if (profile.is_active === false) {
            r.del(`${SESSION_PREFIX}${token}`).catch(() => {});
            sessionCache.delete(token);
            return;
          }
          const freshRole = profile.role || data.role;
          const freshAttrs = { ...(data.attributes || {}), ...(profile.attributes || {}) };
          const freshScopes = profile.scopes || data.scopes || ['*'];
          if (freshRole !== data.role || JSON.stringify(freshAttrs) !== JSON.stringify(data.attributes || {}) || JSON.stringify(freshScopes) !== JSON.stringify(data.scopes || [])) {
            data.role = freshRole;
            data.attributes = freshAttrs;
            data.scopes = freshScopes;
            data._role_synced_at = now;
            r.set(`${SESSION_PREFIX}${token}`, JSON.stringify(data), 'EX', 30 * 24 * 3600).catch(() => {});
            // Invalidate memory cache so next request picks up new role
            sessionCache.delete(token);
          } else {
            data._role_synced_at = now;
            r.set(`${SESSION_PREFIX}${token}`, JSON.stringify(data), 'EX', 30 * 24 * 3600).catch(() => {});
          }
        }).catch(() => {});
      }
    }

    // Session revocation enforcement (fail-open): if this browser's gateway
    // session was revoked elsewhere, drop the local session so the next request
    // re-authenticates. A gateway error/timeout counts as valid -> never a
    // mass-logout on a transient blip.
    if (imperal_id && data.imperal_session_id) {
      const gwUrl2 = gatewayUrl();
      const svc2 = process.env.IMPERAL_SERVICE_TOKEN || process.env.AUTH_SERVICE_TOKEN || '';
      if (svc2) {
        fetch(`${gwUrl2}/v1/auth/sessions/${data.imperal_session_id}/valid`, {
          headers: { 'X-Service-Token': svc2, 'X-Acting-User': imperal_id },
          signal: AbortSignal.timeout(3000),
        }).then(async (resp) => {
          // 2026-07-29 split-brain fix: a hard-deleted user's imperal_id no
          // longer resolves, so /valid's own get_user_or_service dependency
          // 404s BEFORE the handler body ever runs -- this is NOT a transient
          // gateway blip, it is definitive proof the account is gone. The old
          // `if (!resp.ok) return` silently kept serving that stale Redis
          // session forever (up to its 30-day TTL), which is exactly the
          // "log back in and land in the old deleted account" split-brain the
          // owner hit testing user@example.invalid. Only 404/401 (definitive:
          // user/session doesn't exist) drop the session; every other
          // non-ok status (5xx, network error via .catch) stays fail-open,
          // matching the original "never mass-logout on a transient blip"
          // intent.
          if (resp.status === 404 || resp.status === 401) {
            r.del(`${SESSION_PREFIX}${token}`).catch(() => {});
            sessionCache.delete(token);
            return;
          }
          if (!resp.ok) return;
          const j = await resp.json().catch(() => null);
          if (j && j.valid === false) {
            r.del(`${SESSION_PREFIX}${token}`).catch(() => {});
            sessionCache.delete(token);
          }
        }).catch(() => {});
      }
    }

    // Prevent cache from growing unbounded (max 50 entries)
    if (sessionCache.size > 50) {
      const now = Date.now();
      for (const [key, val] of sessionCache) {
        if (now >= val.expires) sessionCache.delete(key);
      }
    }

    return session;
  } catch {
    return null;
  }
}

// React.cache() deduplicates within a single server request.
// In-memory cache deduplicates across concurrent requests (e.g. 4 API routes).
export const getSession = cache(async (): Promise<SessionUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE)?.value;
  if (!token) return null;
  return getSessionFromRedis(token);
});

export async function getSessionToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(COOKIE)?.value ?? null;
}

export async function deleteSession(token: string): Promise<void> {
  sessionCache.delete(token);
  try {
    await getRedis().del(`${SESSION_PREFIX}${token}`);
  } catch {}
}
