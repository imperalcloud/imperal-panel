/**
 * Playwright auth fixture: synthesises an admin session in Redis so
 * visual regression specs can exercise routes behind `__sl_session`.
 *
 * Session format mirrors `src/lib/session.ts::getSessionFromRedis`:
 * Redis DB 0 key `imperal:sess:{token}` → full SessionUser JSON, TTL 7 days.
 *
 * Safe against concurrency: each call mints a unique token. Sessions are
 * deleted on test context cleanup where possible.
 */

import { randomBytes } from 'node:crypto';
import Redis from 'ioredis';

const ADMIN_IMPERAL_ID = process.env.TEST_ADMIN_ID || 'imp_usr_test_admin';
const SESSION_TTL_SECONDS = 7 * 24 * 3600;

let redis: Redis | null = null;

function getRedis(): Redis {
  if (!redis) {
    redis = new Redis({
      host: process.env.REDIS_HOST ?? '127.0.0.1',
      port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
      password: process.env.REDIS_PASS ?? undefined,
      db: 0,
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      connectTimeout: 3000,
      enableReadyCheck: false,
    });
  }
  return redis;
}

export interface AdminSession {
  token: string;
  imperalId: string;
}

export async function createAdminSession(): Promise<AdminSession> {
  const token = randomBytes(32).toString('base64url');
  const payload = {
    uid: ADMIN_IMPERAL_ID,
    user_id: ADMIN_IMPERAL_ID,
    numeric_id: 0,
    imperal_id: ADMIN_IMPERAL_ID,
    platform: 'imperal',
    role: 'admin',
    email: process.env.TEST_ADMIN_EMAIL || 'admin@example.invalid',
    display_name: 'Admin (test fixture)',
    status: 'ok',
    case_limit: null,
    tenant_id: 'default',
    attributes: {},
    scopes: ['*'],
  };

  await getRedis().set(
    `${process.env.SESSION_REDIS_PREFIX || 'imperal:sess:'}${token}`,
    JSON.stringify(payload),
    'EX',
    SESSION_TTL_SECONDS,
  );

  return { token, imperalId: ADMIN_IMPERAL_ID };
}

export async function destroySession(token: string): Promise<void> {
  try {
    await getRedis().del(`${process.env.SESSION_REDIS_PREFIX || 'imperal:sess:'}${token}`);
  } catch {
    // best-effort cleanup
  }
}

export async function closeRedis(): Promise<void> {
  if (redis) {
    try {
      await redis.quit();
    } catch { /* noop */ }
    redis = null;
  }
}
