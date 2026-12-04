// 2026-07-29 SigNoz observability pass: imperal-panel had ZERO telemetry
// invisible to every "Imperal · *" SigNoz dashboard, even though it's the
// user-facing panel.imperal.io service. This wires it up the same way the
// other Imperal services do (SIGNOZ_ENDPOINT / SIGNOZ_API_KEY env vars),
// using Next.js's official instrumentation hook + @vercel/otel so it covers
// both the Node.js server runtime and route handlers automatically.
// Docs: https://nextjs.org/docs/app/guides/open-telemetry
//
// Safe no-op by design: if SIGNOZ_ENDPOINT isn't set, register() returns
// immediately and nothing changes for local/dev environments.
//
// NOTE: the telemetry ingest endpoint sits behind an HAProxy allowlist
// (direct_infra ACL, shared across eu/usa/asia/sg edge nodes) that only
// lets known Imperal infra egress IPs push OTLP data. imperal-panel's
// egress IP was added there on 2026-07-29 to make this work.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (!process.env.SIGNOZ_ENDPOINT) return;

  const { registerOTel } = await import('@vercel/otel');
  const { OTLPTraceExporter } = await import(
    '@opentelemetry/exporter-trace-otlp-http'
  );

  const endpoint = process.env.SIGNOZ_ENDPOINT.replace(/\/v1\/traces$/, '');
  const apiKey = process.env.SIGNOZ_API_KEY || '';
  const headers: Record<string, string> = apiKey
    ? { 'signoz-access-token': apiKey }
    : {};

  registerOTel({
    serviceName: process.env.OTEL_SERVICE_NAME || 'imperal-panel',
    traceExporter: new OTLPTraceExporter({
      url: `${endpoint}/v1/traces`,
      headers,
    }),
  });
}
