/**
 * BFF contract for the marketplace install/uninstall route.
 *
 * The gateway chokepoint (Task 1) now owns the disabled-list + the `extension`
 * SSE event on install/uninstall, so the panel must make exactly ONE gateway
 * call (the marketplace install record) and must surface a gateway error
 * instead of swallowing it.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// auth-gateway.ts reads AUTH_SERVICE_TOKEN at module-init via IIFE and throws if
// missing, set it before any import that transitively loads the module.
process.env.AUTH_SERVICE_TOKEN = 'test-service-token';
process.env.IMPERAL_SERVICE_TOKEN = 'test-service-token';
process.env.AUTH_GATEWAY_URL = 'http://test.local';

vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/resolve-user', () => ({ getImperalId: vi.fn() }));
vi.mock('@/lib/auth-gateway', () => ({ gwFetch: vi.fn() }));

import { getSession } from '@/lib/session';
import { getImperalId } from '@/lib/resolve-user';
import { gwFetch } from '@/lib/auth-gateway';
import { POST, DELETE } from './route';

const reqStub = {} as any;
const ctxFor = (appId: string) => ({ params: Promise.resolve({ appId }) } as any);

beforeEach(() => {
  vi.clearAllMocks();
  (getSession as any).mockResolvedValue({ imperal_id: 'imp_usr_alice', email: 'a@a.com' });
  (getImperalId as any).mockResolvedValue('imp_usr_alice');
});

describe('POST /api/marketplace/apps/[appId]/install', () => {
  it('install makes exactly ONE gateway call (no redundant disable toggle)', async () => {
    (gwFetch as any).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ installed: true, install_count: 1 }),
    });
    const res = await POST(reqStub, ctxFor('tasks'));
    expect((gwFetch as any).mock.calls.length).toBe(1);
    expect(String((gwFetch as any).mock.calls[0][0])).toContain('/v1/marketplace/apps/tasks/install');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.installed).toBe(true);
  });

  it('propagates a gateway error instead of swallowing it', async () => {
    (gwFetch as any).mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: async () => ({ error: 'bad gateway' }),
    });
    const res = await POST(reqStub, ctxFor('tasks'));
    expect((gwFetch as any).mock.calls.length).toBe(1);
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});

describe('DELETE /api/marketplace/apps/[appId]/install', () => {
  it('uninstall makes exactly ONE gateway call', async () => {
    (gwFetch as any).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ installed: false, install_count: 0 }),
    });
    const res = await DELETE(reqStub, ctxFor('tasks'));
    expect((gwFetch as any).mock.calls.length).toBe(1);
    expect(String((gwFetch as any).mock.calls[0][0])).toContain('/v1/marketplace/apps/tasks/install');
    expect(res.status).toBe(200);
  });

  it('propagates a gateway error on uninstall', async () => {
    (gwFetch as any).mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: async () => ({ error: 'boom' }),
    });
    const res = await DELETE(reqStub, ctxFor('tasks'));
    expect(res.status).toBeGreaterThanOrEqual(400);
  });
});
