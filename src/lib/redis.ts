/**
 * Shared Redis singleton for all Panel server-side routes.
 * ONE connection per PM2 worker - no per-request connections.
 */
import Redis from "ioredis";
import { redisHost } from "@/lib/endpoints";

/** The panel's Redis credentials from env, never hardcoded: REDIS_PASS is required
 *  (throws if missing); REDIS_USER is the panel's own Redis ACL user (unset = the
 *  shared `default` user). Spread into every client: `new Redis({ ...redisAuth(), ... })`. */
export function redisAuth(): { username?: string; password: string } {
  const password = process.env.REDIS_PASS;
  if (!password) throw new Error("REDIS_PASS env var is required");
  const username = process.env.REDIS_USER || undefined;
  return username ? { username, password } : { password };
}

let _redis: Redis | null = null;

export function getSharedRedis(): Redis {
  if (!_redis) {
    _redis = new Redis({
      host: redisHost(),
      port: parseInt(process.env.REDIS_PORT || "6379"),
      ...redisAuth(),
      db: 0,
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      connectTimeout: 3000,
      enableReadyCheck: false,
    });
    _redis.on("error", (err: Error) => {
      console.error("[redis] connection error:", err.message);
    });
  }
  return _redis;
}
