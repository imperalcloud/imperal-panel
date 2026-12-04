import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';

export const dynamic = 'force-dynamic';

// Map frontend field names to backend field names
function toBackend(frontendData: Record<string, unknown>): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  if ('confirmation_enabled' in frontendData) mapped.confirmation_enabled = frontendData.confirmation_enabled;
  if ('confirmation_categories' in frontendData) mapped.confirmation_actions = frontendData.confirmation_categories;
  if ('confirmation_overrides' in frontendData) mapped.confirmation_overrides = frontendData.confirmation_overrides;
  if ('retry_limit' in frontendData) mapped.kav_max_retries = frontendData.retry_limit;
  if ('confirmation_timeout' in frontendData) mapped.confirmation_ttl = frontendData.confirmation_timeout;
  if ('routing_context' in frontendData) mapped.routing_context = frontendData.routing_context;
  if ('max_tool_rounds' in frontendData) mapped.max_tool_rounds = frontendData.max_tool_rounds;
  if ('max_response_tokens' in frontendData) mapped.max_response_tokens = frontendData.max_response_tokens;
  if ('notifications' in frontendData) mapped.notifications = frontendData.notifications;
  return mapped;
}

// Map backend response to frontend field names
function toFrontend(backendSettings: Record<string, unknown>): Record<string, unknown> {
  return {
    confirmation_enabled: backendSettings.confirmation_enabled ?? false,
    confirmation_categories: backendSettings.confirmation_actions ?? { destructive: true, write: false },
    confirmation_overrides: backendSettings.confirmation_overrides ?? {},
    retry_limit: backendSettings.kav_max_retries ?? 2,
    confirmation_timeout: backendSettings.confirmation_ttl ?? 300,
    role_policy: backendSettings._policy ?? null,
    can_toggle: backendSettings._user_can_change ?? true,
    routing_context: backendSettings.routing_context ?? 12,
    max_tool_rounds: backendSettings.max_tool_rounds ?? 10,
    max_response_tokens: backendSettings.max_response_tokens ?? 1024,
    notifications: backendSettings.notifications ?? { enabled: true, default: ['bell'], apps: {} },
  };
}

// In-memory cache (10s TTL)
let _settingsCache: { data: any; expires: number; userId: string } | null = null;

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.imperal_id || session.user_id;

  // Check cache
  if (_settingsCache && _settingsCache.userId === userId && Date.now() < _settingsCache.expires) {
    return NextResponse.json(_settingsCache.data);
  }

  const res = await gwFetch(`/v1/internal/users/${userId}/settings`);
  if (!res.ok) {
    // Return defaults when endpoint is not available
    return NextResponse.json({
      confirmation_enabled: false,
      confirmation_categories: { destructive: true, write: false },
      confirmation_overrides: {},
      retry_limit: 2,
      confirmation_timeout: 300,
      role_policy: null,
      can_toggle: true,
      routing_context: 12,
      max_tool_rounds: 10,
      max_response_tokens: 1024,
      notifications: { enabled: true, default: ['bell'], apps: {} },
    });
  }
  const data = await res.json();
  const frontendData = toFrontend(data.settings || data);
  _settingsCache = { data: frontendData, expires: Date.now() + 10_000, userId };
  return NextResponse.json(frontendData);
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = session.imperal_id || session.user_id;

  const body = await req.json();
  const backendBody = toBackend(body);

  const res = await gwFetch(`/v1/internal/users/${userId}/settings`, {
    method: 'PATCH',
    body: JSON.stringify(backendBody),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Failed to save settings' }));
    return NextResponse.json(err, { status: res.status });
  }
  const data = await res.json();
  return NextResponse.json(toFrontend(data.settings || data));
}
