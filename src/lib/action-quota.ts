import { gatewayUrl } from "@/lib/endpoints";
// Monthly action-quota gate, the decision comes from the gateway's ONE
// resolver (app/actions/quota.py: free tier blocks at its limit, paid plans
// are unlimited, admins exempt, explicit per-user overrides win). FAIL-OPEN:
// a gateway hiccup must never block chat.
const GW_TOKEN = process.env.IMPERAL_SERVICE_TOKEN || process.env.AUTH_SERVICE_TOKEN || '';

export type QuotaVerdict = {
  allowed: boolean;
  used?: number | null;
  limit?: number | null;
  month?: string;
};

export async function checkActionQuota(userId: string): Promise<QuotaVerdict> {
  try {
    const res = await fetch(
      `${gatewayUrl()}/v1/internal/actions/quota?user_id=${encodeURIComponent(userId)}`,
      { headers: { 'X-Service-Token': GW_TOKEN }, cache: 'no-store' }
    );
    if (!res.ok) return { allowed: true };
    const q = await res.json();
    if (q && q.allowed === false) return q as QuotaVerdict;
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}

export function quotaErrorMessage(q: QuotaVerdict): string {
  return `Monthly action limit reached (${q.used}/${q.limit}). Upgrade your plan to continue.`;
}
