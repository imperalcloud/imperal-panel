import { describe, it, expect, vi, beforeEach } from 'vitest';

process.env.AUTH_SERVICE_TOKEN = 'test-service-token';
process.env.AUTH_GATEWAY_URL = 'http://test.local';

vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/auth-gateway', () => ({ gwFetch: vi.fn() }));

import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';
import { GET, POST } from './route';

beforeEach(() => { vi.clearAllMocks(); });

describe('GET /api/connections', () => {
  it('proxies to the gateway with the acting user and returns its JSON', async () => {
    (getSession as any).mockResolvedValue({ imperal_id: 'u1' });
    (gwFetch as any).mockResolvedValue(
      new Response(JSON.stringify({ connections: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const res = await GET();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ connections: [] });
    expect((gwFetch as any).mock.calls[0][0]).toBe('/v1/connections');
    expect((gwFetch as any).mock.calls[0][1]).toMatchObject({ method: 'GET' });
    expect((gwFetch as any).mock.calls[0][2]).toBe('u1');
  });

  it('returns 401 with no active session and never calls the gateway', async () => {
    (getSession as any).mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect((gwFetch as any).mock.calls.length).toBe(0);
  });
});

describe('POST /api/connections', () => {
  it('proxies the create body to the gateway with the acting user', async () => {
    (getSession as any).mockResolvedValue({ imperal_id: 'u1' });
    (gwFetch as any).mockResolvedValue(
      new Response(JSON.stringify({ id: 'c1', kind: 'ssh' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const body = { kind: 'ssh', endpoint: '1.2.3.4:22', username: 'root', auth_mode: 'key', private_key: 'KEY' };
    const req = new Request('http://test.local/api/connections', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    const res = await POST(req as any);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'c1', kind: 'ssh' });
    expect((gwFetch as any).mock.calls[0][0]).toBe('/v1/connections');
    expect((gwFetch as any).mock.calls[0][1]).toMatchObject({ method: 'POST', body: JSON.stringify(body) });
    expect((gwFetch as any).mock.calls[0][2]).toBe('u1');
  });

  it('returns 401 with no active session and never calls the gateway', async () => {
    (getSession as any).mockResolvedValue(null);
    const req = new Request('http://test.local/api/connections', { method: 'POST', body: '{}' });

    const res = await POST(req as any);

    expect(res.status).toBe(401);
    expect((gwFetch as any).mock.calls.length).toBe(0);
  });
});
