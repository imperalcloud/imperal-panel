import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { registryUrl } from "@/lib/endpoints";

const KEY: string = (() => {
  const _v = process.env.REGISTRY_API_KEY;
  if (!_v) throw new Error('REGISTRY_API_KEY env var is required');
  return _v;
})();
/** Flatten registry app into the shape ExtensionsTab expects */
function normalizeApp(app: any) {
  const meta = app.config?.metadata || {};
  return {
    app_id: app.app_id,
    display_name: app.display_name || meta.short_description || app.app_id,
    description: meta.short_description || app.description || '',
    status: app.status,
    version: app.version || meta.version,
    icon: meta.icon || app.icon,
    required_scopes: app.required_scopes || [],
    tools: app.tools || [],
    config: app.config,
  };
}

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  try {
    const res = await fetch(`${registryUrl()}/v1/apps`, {
      headers: { 'x-api-key': KEY },
      cache: 'no-store',
    });
    if (!res.ok) return NextResponse.json({ apps: [] });
    const raw = await res.json();
    const apps = Array.isArray(raw) ? raw.map(normalizeApp) : [];
    return NextResponse.json({ apps });
  } catch {
    return NextResponse.json({ apps: [] });
  }
}
