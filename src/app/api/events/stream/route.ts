import { NextRequest } from "next/server";
import { getSession } from "@/lib/session";
import { gatewayUrl } from "@/lib/endpoints";

const TOKEN =
  process.env.AUTH_GATEWAY_SERVICE_TOKEN ||
  process.env.AUTH_SERVICE_TOKEN ||
  "";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * SSE proxy: streams events from Auth Gateway to browser.
 * Uses ReadableStream with manual pipe to avoid Next.js buffering.
 *
 * Federal tenant isolation (2026-04-25):
 * The proxy now resolves the server-side session and forwards the
 * authenticated user's imperal_id to auth-gw via ?user_id=<imperal_id>.
 * Auth-gw (events/router.py) honours this in combination with the
 * X-Service-Token header to enable the per-user SSE filter, every
 * browser session only receives events addressed to its own user, even
 * though the upstream call is service-authenticated. Without this,
 * every Panel session in a tenant received the unfiltered firehose
 * including foreign users' task previews and confirmation events.
 *
 * Unauthenticated requests are rejected with 401 instead of falling
 * back to the firehose.
 *
 * Upstream lifecycle (2026-07-23):
 * The upstream fetch is bound to an AbortController fired on client
 * disconnect (req.signal) and on stream cancel(), the abort event
 * alone does not cover every disconnect path for streaming responses,
 * and a fetch without a signal is never torn down. Leaked upstream
 * SSE sockets saturated auth-gw uvicorn per-worker concurrency and
 * every login got 503 (outage 2026-07-23).
 */
export async function GET(req: NextRequest) {
  const tenantId = req.nextUrl.searchParams.get("tenant_id") || "default";

  const session = await getSession();
  if (!session || !session.imperal_id) {
    return new Response("Unauthorized", { status: 401 });
  }
  const userId = session.imperal_id;
  // If the session also pins a tenant, use that, defence in depth against
  // a client passing ?tenant_id= for a tenant the session does not belong to.
  const effectiveTenant = session.tenant_id || tenantId;

  const upstreamAbort = new AbortController();

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      let aborted = false;

      const onClientAbort = () => {
        aborted = true;
        upstreamAbort.abort();
        try { controller.close(); } catch {}
      };
      req.signal.addEventListener("abort", onClientAbort);

      try {
        const upstreamUrl =
          `${gatewayUrl()}/v1/events/stream` +
          `?tenant_id=${encodeURIComponent(effectiveTenant)}` +
          `&user_id=${encodeURIComponent(userId)}`;
        const resp = await fetch(upstreamUrl, {
          headers: { "X-Service-Token": TOKEN },
          signal: upstreamAbort.signal,
        });

        if (!resp.ok || !resp.body) {
          controller.enqueue(encoder.encode("data: {\"error\":\"upstream unavailable\"}\n\n"));
          controller.close();
          return;
        }

        const reader = resp.body.getReader();

        while (!aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          // Forward raw SSE bytes to client
          controller.enqueue(value);
        }

        try { reader.cancel(); } catch {}
      } catch (err) {
        if (!aborted) {
          try {
            controller.enqueue(
              encoder.encode(`data: {"error":"${(err as Error).message}"}\n\n`)
            );
          } catch {}
        }
      } finally {
        // Always release the upstream socket, every exit path must
        // tear down the auth-gw connection.
        upstreamAbort.abort();
        req.signal.removeEventListener("abort", onClientAbort);
        if (!aborted) {
          try { controller.close(); } catch {}
        }
      }
    },
    cancel() {
      // HTTP layer cancelled the response stream (client socket closed)
      // without firing req.signal, still release the upstream socket.
      upstreamAbort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
