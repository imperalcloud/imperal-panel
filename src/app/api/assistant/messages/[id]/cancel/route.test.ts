import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRedis = vi.hoisted(() => ({ get: vi.fn() }));
const mockGwFetch = vi.hoisted(() => vi.fn());

vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/redis', () => ({ redisAuth: () => ({ password: 'test' }) }));
vi.mock('@/lib/auth-gateway', () => ({ gwFetch: mockGwFetch }));
vi.mock('ioredis', () => {
  function MockRedis() { return mockRedis; }
  MockRedis.prototype = mockRedis;
  return { default: MockRedis };
});

import { POST } from './route';
import { NextRequest } from 'next/server';
import { getSession } from '@/lib/session';

function req(id: string) {
  return new NextRequest(`http://localhost/api/assistant/messages/${id}/cancel`, { method: 'POST' });
}

describe('POST /api/assistant/messages/[id]/cancel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('401 without session', async () => {
    (getSession as any).mockResolvedValue(null);
    const res = await POST(req('123'), { params: Promise.resolve({ id: '123' }) });
    expect(res.status).toBe(401);
    expect(mockGwFetch).not.toHaveBeenCalled();
  });

  it("a stranger's turn is refused by the gateway's owner check, never by a transcript scan", async () => {
    (getSession as any).mockResolvedValue({ user_id: 'u1' });
    mockGwFetch.mockResolvedValue({ ok: false, status: 404, json: () => Promise.resolve({ detail: 'no such turn' }) });
    const res = await POST(req('123'), { params: Promise.resolve({ id: '123' }) });
    expect(res.status).toBe(404);
    expect(mockRedis.get).not.toHaveBeenCalled();
  });

  it('FLAG-1: forwards to the auth-gateway POST /v1/chat/stop with X-Acting-User via gwFetch', async () => {
    (getSession as any).mockResolvedValue({ user_id: 'u1' });
    mockGwFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ ok: true, assistant_message_id: '123', status: 'cancel_requested' }),
    });

    const res = await POST(req('123'), { params: Promise.resolve({ id: '123' }) });

    expect(mockGwFetch).toHaveBeenCalledWith(
      '/v1/chat/stop',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ assistant_message_id: '123' }) }),
      'u1',
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('cancel_requested');
  });

  it('propagates a non-2xx gateway response instead of a fake 501 "deferred"', async () => {
    (getSession as any).mockResolvedValue({ user_id: 'u1' });
    mockGwFetch.mockResolvedValue({
      ok: false,
      status: 400,
      json: () => Promise.resolve({ detail: 'invalid assistant_message_id' }),
    });

    const res = await POST(req('123'), { params: Promise.resolve({ id: '123' }) });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.detail).toBe('invalid assistant_message_id');
  });

  it('returns 502 when the gateway call throws', async () => {
    (getSession as any).mockResolvedValue({ user_id: 'u1' });
    mockGwFetch.mockRejectedValue(new Error('connect ECONNREFUSED'));

    const res = await POST(req('123'), { params: Promise.resolve({ id: '123' }) });
    expect(res.status).toBe(502);
  });
});
