import { getSession } from '@/lib/session';
import { gatewayUrl } from "@/lib/endpoints";

const SERVICE_TOKEN = process.env.AUTH_SERVICE_TOKEN!;

export async function POST(req: Request): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }

  // Body is multipart FormData (audio file). Using gwFetch here would inject
  // Content-Type: application/json and corrupt the multipart boundary, so we
  // do a raw fetch instead and let the runtime set the correct Content-Type header.
  const form = await req.formData();
  // Best-effort audio size for latency instrumentation; never blocks the request.
  let audioBytes = -1;
  const audioField = form.get('audio');
  if (audioField && typeof audioField === 'object' && 'size' in audioField) {
    audioBytes = (audioField as Blob).size;
  }

  const t0 = Date.now();
  const res = await fetch(`${gatewayUrl()}/v1/voice/stt`, {
    method: 'POST',
    headers: {
      'X-Service-Token': SERVICE_TOKEN,
      'X-Acting-User': session.imperal_id,
    },
    body: form,  // DO NOT set Content-Type, fetch sets the multipart boundary
    cache: 'no-store',
  });
  console.log('[voice/stt] bytes=%d gateway_ms=%d status=%d', audioBytes, Date.now() - t0, res.status);

  return new Response(await res.text(), {
    status: res.status,
    headers: { 'content-type': 'application/json' },
  });
}
