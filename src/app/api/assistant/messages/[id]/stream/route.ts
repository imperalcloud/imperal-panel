import { NextRequest } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';
import { actingId } from '@/lib/chat-turn';
import Redis from 'ioredis';
import { redisAuth } from '@/lib/redis';
import { redisHost } from "@/lib/endpoints";

const REDIS_PORT = parseInt(process.env.REDIS_PORT || '6379');

let _rw: Redis | null = null;
function sharedRedis(): Redis {
  if (!_rw) {
    _rw = new Redis({
      host: redisHost(), port: REDIS_PORT, ...redisAuth(), db: 0,
      maxRetriesPerRequest: 2, connectTimeout: 3000, enableReadyCheck: false,
    });
  }
  return _rw;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  if (!session) {
    return new Response('Unauthorized', { status: 401 });
  }
  const { id: asstId } = await params;

  // Authorization: the gateway's turn-owner note (set when the turn was sent)
  // must name the caller -- its owner-scoped live view answers 404 otherwise.
  const owner = await gwFetch(`/v1/chat/turn/${encodeURIComponent(asstId)}/live`, {}, actingId(session));
  if (!owner.ok) {
    return new Response('Forbidden', { status: 403 });
  }

  const lastEventIdHeader = req.headers.get('Last-Event-ID');
  const streamKey = `imperal:chat:stream:${asstId}`;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const sub = sharedRedis().duplicate();
      let closed = false;
      // Last-Event-ID is the Redis stream entryId from a prior session.
      // XREAD expects a valid Redis stream ID like `1714517233000-0`.
      let lastId = lastEventIdHeader ?? '0-0';

      const watchdog = setTimeout(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(
            `event: error\ndata: {"category":"errors","key":"errors.stream_timeout","message":"backend did not respond","retryable":false}\n\n`
          ));
        } catch {}
        closed = true;
        try { controller.close(); } catch {}
        sub.disconnect();
      }, 10 * 60 * 1000); // 10 min watchdog

      req.signal.addEventListener('abort', () => {
        closed = true;
        clearTimeout(watchdog);
        sub.disconnect();
        try { controller.close(); } catch {}
      });

      // Initial comment to flush SSE headers
      try {
        controller.enqueue(encoder.encode(`: connected\n\n`));
      } catch {
        closed = true;
        sub.disconnect();
        clearTimeout(watchdog);
        return;
      }

      while (!closed) {
        try {
          const result = await (sub as any).xread('BLOCK', 30000, 'STREAMS', streamKey, lastId);
          if (!result) continue; // idle timeout → re-issue
          for (const [, entries] of result as any[]) {
            for (const [entryId, fields] of entries) {
              const fmap: Record<string, string> = {};
              for (let i = 0; i < fields.length; i += 2) fmap[fields[i]] = fields[i + 1];
              const seq = fmap.seq ?? '0';  // logical counter from backend
              const type = fmap.type;
              // Inject seq into the data JSON so the hook can dedup.
              // The SSE id: field uses Redis entryId so Last-Event-ID is a valid XREAD cursor.
              let dataWithSeq = fmap.data;
              try {
                const parsed = JSON.parse(fmap.data);
                parsed._seq = Number(seq);
                dataWithSeq = JSON.stringify(parsed);
              } catch {
                // If data isn't valid JSON, preserve it unchanged. Hook's onToken will skip.
              }
              try {
                controller.enqueue(encoder.encode(
                  `id: ${entryId}\nevent: ${type}\ndata: ${dataWithSeq}\n\n`
                ));
              } catch {
                closed = true;
                break;
              }
              lastId = entryId;
              if (type === 'done' || type === 'error') {
                closed = true;
                break;
              }
            }
            if (closed) break;
          }
        } catch (e: any) {
          if (closed) break;
          try {
            controller.enqueue(encoder.encode(
              `event: error\ndata: {"category":"errors","key":"errors.stream_broken","message":${JSON.stringify(e?.message ?? String(e))},"retryable":true}\n\n`
            ));
          } catch {}
          closed = true;
          break;
        }
      }
      clearTimeout(watchdog);
      sub.disconnect();
      try { controller.close(); } catch {}
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
