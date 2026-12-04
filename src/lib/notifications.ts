/**
 * Notifications Redis client + helpers.
 *
 * The platform session store lives on DB 0 (see lib/redis.ts, lib/session.ts).
 * Push notifications are written by the Auth Gateway's POST /v1/internal/notify
 * to a SEPARATE database: DB 1, keyed `imperal:notifications:{imperal_id}`,
 * RPUSH (oldest at head, newest at tail), 24h TTL. Reading DB 0 would always
 * return empty, so this module keeps its own DB-1 connection.
 *
 * ONE connection per PM2 worker, singleton, lazy-connect.
 */
import Redis from "ioredis";
import { redisAuth } from '@/lib/redis';
import { redisHost } from "@/lib/endpoints";

let _notifRedis: Redis | null = null;

/** Dedicated client for the notifications database (DB 1). */
export function getNotificationsRedis(): Redis {
  if (!_notifRedis) {
    _notifRedis = new Redis({
      host: redisHost(),
      port: parseInt(process.env.REDIS_PORT || "6379"),
      ...redisAuth(),
      // Notifications live on DB 1 (Auth Gateway REDIS_URL), NOT DB 0.
      db: parseInt(process.env.NOTIFICATIONS_REDIS_DB || "1"),
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      connectTimeout: 3000,
      enableReadyCheck: false,
    });
    _notifRedis.on("error", (err: Error) => {
      console.error("[notifications-redis] connection error:", err.message);
    });
  }
  return _notifRedis;
}

/**
 * A structured fact a producer wants RENDERED rather than read as prose --
 * currently an automation run's spend (credits / cost / tokens / calls /
 * model). Telegram can only take the flat sentence, so producers keep
 * writing that too; the panel has real chips, and rendering the numbers as
 * data is the difference between a chip row and "· $0.14 · 190,215 tokens"
 * glued onto the end of a sentence.
 */
export interface NotificationChip {
  label: string;
  kind: string;
  value?: number;
}

export interface NotificationMeta {
  chips?: NotificationChip[];
  status?: string;
  rule_id?: number;
}

export interface NotificationItem {
  user_id: string;
  message: string;
  channel: string;
  extension_id: string;
  timestamp: string;
  /** Optional: absent on every legacy record, so callers must treat it as such. */
  meta?: NotificationMeta;
}

const MAX_ITEMS = 50;

function notificationsKey(imperalId: string): string {
  return `imperal:notifications:${imperalId}`;
}

/**
 * Read a user's notifications, newest-first, capped at 50.
 * The Gateway RPUSHes (newest at the tail), so we reverse the list.
 * Never throws, returns [] on any Redis/parse error so the bell stays silent
 * instead of erroring the page.
 */
export async function readNotifications(
  imperalId: string,
): Promise<NotificationItem[]> {
  if (!imperalId) return [];
  try {
    const r = getNotificationsRedis();
    // Fetch the most recent MAX_ITEMS from the tail (negative indexes), then
    // reverse so the freshest entry is first.
    const raw = await r.lrange(notificationsKey(imperalId), -MAX_ITEMS, -1);
    const items: NotificationItem[] = [];
    for (let i = raw.length - 1; i >= 0; i--) {
      try {
        const parsed = JSON.parse(raw[i]);
        if (parsed && typeof parsed.message === "string") {
          const item: NotificationItem = {
            user_id: String(parsed.user_id ?? imperalId),
            message: String(parsed.message),
            channel: String(parsed.channel ?? "default"),
            extension_id: String(parsed.extension_id ?? ""),
            timestamp: String(parsed.timestamp ?? ""),
          };
          // Structured extras, validated field by field: a producer bug must
          // degrade to "no chips" (the message still reads fine), never to a
          // crashed bell. Anything unrecognised is dropped rather than trusted.
          const m = parsed.meta;
          if (m && typeof m === "object") {
            const chips: NotificationChip[] = [];
            if (Array.isArray(m.chips)) {
              for (const c of m.chips) {
                if (!c || typeof c !== "object") continue;
                if (typeof c.label !== "string" || !c.label) continue;
                chips.push({
                  label: c.label,
                  kind: typeof c.kind === "string" ? c.kind : "info",
                  ...(typeof c.value === "number" && Number.isFinite(c.value)
                    ? { value: c.value }
                    : {}),
                });
              }
            }
            const meta: NotificationMeta = {};
            if (chips.length) meta.chips = chips;
            if (typeof m.status === "string") meta.status = m.status;
            if (typeof m.rule_id === "number") meta.rule_id = m.rule_id;
            if (Object.keys(meta).length) item.meta = meta;
          }
          items.push(item);
        }
      } catch {
        // Skip malformed entries, one bad row must not break the feed.
      }
    }
    return items;
  } catch {
    return [];
  }
}

/**
 * Mark all of a user's notifications read by clearing the list (v1 semantics:
 * "mark all read on open"). Idempotent; never throws.
 */
export async function clearNotifications(imperalId: string): Promise<void> {
  if (!imperalId) return;
  try {
    await getNotificationsRedis().del(notificationsKey(imperalId));
  } catch {
    // Best-effort, a failed clear just means the badge reappears next poll.
  }
}
