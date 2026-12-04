import { describe, it, expect, vi, beforeEach } from 'vitest';

process.env.AUTH_SERVICE_TOKEN = 'test-service-token';
process.env.AUTH_GATEWAY_URL = 'http://test.local';

vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/auth-gateway', () => ({ gwFetch: vi.fn() }));

import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';
import { GET } from './route';

beforeEach(() => { vi.clearAllMocks(); });

describe('GET /api/connectors/telegram/status', () => {
  it('proxies to the gateway with the acting user and returns its JSON', async () => {
    (getSession as any).mockResolvedValue({ imperal_id: 'u1' });
    (gwFetch as any).mockResolvedValue(
      new Response(JSON.stringify({ linked: true }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const res = await GET();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ linked: true });
    expect((gwFetch as any).mock.calls[0][0]).toBe('/v1/connectors/telegram/status');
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
