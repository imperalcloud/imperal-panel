import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import Redis from 'ioredis';
import { redisAuth } from '@/lib/redis';
import { redisHost } from "@/lib/endpoints";

const REDIS_PORT = parseInt(process.env.REDIS_PORT || '6379');

let _redis: Redis | null = null;
function getRedis(): Redis {
  if (!_redis) {
    _redis = new Redis({ host: redisHost(), port: REDIS_PORT, ...redisAuth(), db: 0, maxRetriesPerRequest: 2, connectTimeout: 3000, enableReadyCheck: false });
  }
  return _redis;
}

const REDIS_KEY = 'imperal:platform:assistant';
const DEFAULTS = { name: 'Webbee', avatar: '' };

export const dynamic = 'force-dynamic';

/**
 * GET /api/platform/assistant, public (any authenticated user)
 * Returns system assistant name + avatar from Redis cache.
 */
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  try {
    const r = getRedis();
    const raw = await r.get(REDIS_KEY);
    if (raw) return NextResponse.json(JSON.parse(raw));
  } catch {}

  return NextResponse.json(DEFAULTS);
}
