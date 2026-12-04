import { registryUrl } from "@/lib/endpoints";
// Server-side helpers for imperal-registry
const KEY: string = (() => {
  const _v = process.env.REGISTRY_API_KEY;
  if (!_v) throw new Error('REGISTRY_API_KEY env var is required');
  return _v;
})();
const H = () => ({ 'x-api-key': KEY, 'Content-Type': 'application/json' });

export interface ExtensionManifest {
  id: string;
  display_name: string;
  description: string;
  version: string;
  status: string;
  persona: string;
  tools: Array<{ id: string; name: string; description: string }>;
  ui: {
    sidebar: {
      type: string;
      display: { label: string; subtitle?: string; badge?: string };
      create?: { label: string; fields: Array<{ name: string; type: string; label: string; required?: boolean }> };
    };
    right_panel: {
      tabs: Array<{
        id: string;
        label: string;
        icon: string;
        sections: Array<{ type: string; [key: string]: any }>;
      }>;
    };
  };
}

export interface UserExtension {
  id: number;
  user_id: number;
  extension_id: string;
  status: string;
  activated_at: string;
  display_name: string;
  description: string;
  manifest: ExtensionManifest;
}

export async function getUserExtensions(userId: number): Promise<UserExtension[]> {
  try {
    const res = await fetch(`${registryUrl()}/user-extensions/${userId}`, {
      headers: H(), cache: 'no-store',
    });
    if (!res.ok) return [];
    return res.json();
  } catch { return []; }
}

export async function getAllExtensions(): Promise<any[]> {
  try {
    const res = await fetch(`${registryUrl()}/extensions`, { headers: H(), cache: 'no-store' });
    if (!res.ok) return [];
    return res.json();
  } catch { return []; }
}

export async function activateExtension(userId: number, extId: string) {
  const res = await fetch(`${registryUrl()}/user-extensions`, {
    method: 'POST', headers: H(),
    body: JSON.stringify({ user_id: userId, extension_id: extId }),
  });
  if (!res.ok) throw new Error(`activate ${res.status}`);
  return res.json();
}

export async function deactivateExtension(userId: number, extId: string) {
  const res = await fetch(`${registryUrl()}/user-extensions/${userId}/${extId}`, {
    method: 'DELETE', headers: H(),
  });
  return res.json();
}
