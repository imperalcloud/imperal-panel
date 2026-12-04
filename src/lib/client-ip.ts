import { headers } from 'next/headers';

// The visitor's address as this host's nginx saw it (it overwrites X-Real-IP with
// $remote_addr), passed to the gateway on every auth call. The gateway trusts this
// header only from the panel's own Sovereign Wire address and uses it for its login
// log and per-visitor rate limit (2026-11-01 incident: ten accounts were taken
// through the panel while the gateway saw only the panel's address).
export async function clientIpHeader(): Promise<Record<string, string>> {
  const ip = ((await headers()).get('x-real-ip') || '').trim();
  return ip ? { 'X-Imperal-Client-IP': ip } : {};
}
