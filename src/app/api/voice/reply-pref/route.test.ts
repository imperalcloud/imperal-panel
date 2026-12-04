import { describe, it, expect, vi, beforeEach } from 'vitest';

process.env.AUTH_SERVICE_TOKEN = 'test-service-token';
process.env.AUTH_GATEWAY_URL = 'http://test.local';

vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/auth-gateway', () => ({ gwFetch: vi.fn() }));

import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';
import { GET, PUT } from './route';

beforeEach(() => { vi.clearAllMocks(); });

describe('/api/voice/reply-pref', () => {
  it('GET proxies to the gateway with the acting user', async () => {
    (getSession as any).mockResolvedValue({ imperal_id: 'u1' });
    (gwFetch as any).mockResolvedValue(
      new Response(JSON.stringify({ reply_mode: 'on' }), { status: 200 }),
    );
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ reply_mode: 'on' });
    expect((gwFetch as any).mock.calls[0][0]).toBe('/v1/voice/reply-pref');
    expect((gwFetch as any).mock.calls[0][1]).toMatchObject({ method: 'GET' });
    expect((gwFetch as any).mock.calls[0][2]).toBe('u1');
  });

  it('PUT forwards the body and returns the gateway response', async () => {
    (getSession as any).mockResolvedValue({ imperal_id: 'u1' });
    (gwFetch as any).mockResolvedValue(
      new Response(JSON.stringify({ reply_mode: 'off' }), { status: 200 }),
    );
    const req = new Request('http://x/api/voice/reply-pref', {
      method: 'PUT', body: JSON.stringify({ mode: 'off' }),
    });
    const res = await PUT(req);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ reply_mode: 'off' });
    expect((gwFetch as any).mock.calls[0][0]).toBe('/v1/voice/reply-pref');
    expect((gwFetch as any).mock.calls[0][1]).toMatchObject({ method: 'PUT' });
  });

  it('GET returns 401 without a session', async () => {
    (getSession as any).mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect((gwFetch as any).mock.calls.length).toBe(0);
  });
});
