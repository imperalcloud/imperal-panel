import { gatewayUrl } from "@/lib/endpoints";

export async function exchangeCode(code: string): Promise<{ session_token: string; user: any } | null> {
  try {
    const res = await fetch(`${gatewayUrl()}/auth/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function logoutSession(token: string): Promise<void> {
  try {
    await fetch(`${gatewayUrl()}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {}
}

export async function validateInvite(rawToken: string): Promise<{ valid: boolean; email_hint?: string }> {
  try {
    const res = await fetch(`${gatewayUrl()}/auth/invites/validate/${rawToken}`, { cache: 'no-store' });
    return await res.json();
  } catch {
    return { valid: false };
  }
}

export async function createInvite(sessionToken: string, data: { email?: string; expires_in_days: number }) {
  const res = await fetch(`${gatewayUrl()}/auth/invites`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${sessionToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    cache: 'no-store',
  });
  return res.json();
}

export async function listInvites(sessionToken: string) {
  const res = await fetch(`${gatewayUrl()}/auth/invites`, {
    headers: { Authorization: `Bearer ${sessionToken}` },
    cache: 'no-store',
  });
  return res.json();
}

export async function revokeInvite(sessionToken: string, inviteId: number) {
  const res = await fetch(`${gatewayUrl()}/auth/invites/${inviteId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${sessionToken}` },
    cache: 'no-store',
  });
  return res.json();
}
