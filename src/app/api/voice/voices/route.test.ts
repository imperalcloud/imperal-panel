import { describe, it, expect, vi, beforeEach } from 'vitest';

// Set env vars before any module import that reads them at init time.
process.env.AUTH_SERVICE_TOKEN = 'test-service-token';
process.env.IMPERAL_SERVICE_TOKEN = 'test-service-token';
process.env.AUTH_GATEWAY_URL = 'http://test.local';

vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/auth-gateway', () => ({ gwFetch: vi.fn() }));

import { getSession } from '@/lib/session';
import { gwFetch } from '@/lib/auth-gateway';
import { GET } from './route';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /api/voice/voices', () => {
  it('returns 200 with voices JSON from the gateway', async () => {
    (getSession as any).mockResolvedValue({ imperal_id: 'u1' });
    (gwFetch as any).mockResolvedValue(
      new Response(JSON.stringify([{ id: 'alloy', label: 'Alloy' }]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );

    const res = await GET();

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual([{ id: 'alloy', label: 'Alloy' }]);
    expect((gwFetch as any).mock.calls.length).toBe(1);
    expect((gwFetch as any).mock.calls[0][0]).toBe('/v1/voice/voices');
    expect((gwFetch as any).mock.calls[0][1]).toMatchObject({ method: 'GET' });
    expect((gwFetch as any).mock.calls[0][2]).toBe('u1');
  });

  it('returns 401 when there is no active session', async () => {
    (getSession as any).mockResolvedValue(null);

    const res = await GET();

    expect(res.status).toBe(401);
    expect((gwFetch as any).mock.calls.length).toBe(0);
  });
});
