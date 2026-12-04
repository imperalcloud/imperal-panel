import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSession } from "@/lib/session";
import { SecretManagerCard, SecretRow, WebhookEntry } from "./SecretManagerCard";

async function fetchJSON<T>(extId: string, suffix: string, fallback: T): Promise<T> {
  const h = await headers();
  const cookie = h.get("cookie") || "";
  const host = h.get("host") || "localhost";
  const proto = h.get("x-forwarded-proto") || "http";
  const res = await fetch(
    `${proto}://${host}/api/extensions/${encodeURIComponent(extId)}${suffix}`,
    { headers: { cookie }, cache: "no-store" },
  );
  if (!res.ok) return fallback;
  try {
    return (await res.json()) as T;
  } catch {
    return fallback;
  }
}

export default async function SecretsPage({
  params,
}: {
  params: Promise<{ extId: string }>;
}) {
  const { extId } = await params;
  const session = await getSession();
  if (!session) redirect("/login");

  // Parallel fetch: secret rows (auth'd) + webhook list (public).
  const [secrets, webhooks] = await Promise.all([
    fetchJSON<SecretRow[]>(extId, "/secrets", []),
    fetchJSON<WebhookEntry[]>(extId, "/webhooks", []),
  ]);

  return (
    <div className="mx-auto max-w-3xl p-6">
      <nav className="mb-4 text-sm text-muted-foreground">
        <a href={`/ext/${encodeURIComponent(extId)}`} className="hover:underline">
          ← Back to {extId}
        </a>
      </nav>
      <h1 className="mb-1 text-2xl font-bold">
        <code className="text-lg">{extId}</code> · Secrets
      </h1>
      <SecretManagerCard
        extId={extId}
        initialSecrets={secrets}
        initialWebhooks={webhooks}
      />
    </div>
  );
}
