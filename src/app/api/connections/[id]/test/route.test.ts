import { describe, it, expect, vi, beforeEach } from 'vitest';

process.env.AUTH_SERVICE_TOKEN = 'test-service-token';
process.env.AUTH_GATEWAY_URL = 'http://test.local';

vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/auth-gateway', () => ({ gwFetch: vi.fn() }));

import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';
import { POST } from './route';

beforeEach(() => { vi.clearAllMocks(); });

function ctx(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe('POST /api/connections/[id]/test', () => {
  it('proxies to the gateway with the acting user and returns its JSON', async () => {
    (getSession as any).mockResolvedValue({ imperal_id: 'u1' });
    (gwFetch as any).mockResolvedValue(
      new Response(JSON.stringify({ ok: true, detail: 'reachable' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const req = new Request('http://test.local/api/connections/c1/test', { method: 'POST' });

    const res = await POST(req as any, ctx('c1'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, detail: 'reachable' });
    expect((gwFetch as any).mock.calls[0][0]).toBe('/v1/connections/c1/test');
    expect((gwFetch as any).mock.calls[0][1]).toMatchObject({ method: 'POST' });
    expect((gwFetch as any).mock.calls[0][2]).toBe('u1');
  });

  it('returns 401 with no active session and never calls the gateway', async () => {
    (getSession as any).mockResolvedValue(null);
    const req = new Request('http://test.local/api/connections/c1/test', { method: 'POST' });

    const res = await POST(req as any, ctx('c1'));

    expect(res.status).toBe(401);
    expect((gwFetch as any).mock.calls.length).toBe(0);
  });
});
