import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRedis = vi.hoisted(() => ({
  get: vi.fn(),
  xread: vi.fn(),
  duplicate: vi.fn(),
  disconnect: vi.fn(),
}));

const mockGwFetch = vi.hoisted(() => vi.fn());
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/redis', () => ({ redisAuth: () => ({ password: 'test' }) }));
vi.mock('@/lib/auth-gateway', () => ({ gwFetch: mockGwFetch }));

vi.mock('ioredis', () => {
  // Constructor fn: when called with `new`, returns mockRedis instance
  function MockRedis() { return mockRedis; }
  MockRedis.prototype = mockRedis;
  return { default: MockRedis };
});

import { GET } from './route';
import { NextRequest } from 'next/server';
import { getSession } from '@/lib/session';

describe('GET /api/assistant/messages/[id]/stream', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRedis.duplicate.mockReturnValue(mockRedis);
  });

  it('401 without session', async () => {
    (getSession as any).mockResolvedValue(null);
    const req = new NextRequest('http://localhost/api/assistant/messages/123/stream');
    const res = await GET(req, { params: Promise.resolve({ id: '123' }) });
    expect(res.status).toBe(401);
  });

  it("403 when the gateway does not know the turn as the caller's (turn-owner)", async () => {
    (getSession as any).mockResolvedValue({ user_id: 'u1' });
    mockGwFetch.mockResolvedValue({ ok: false, status: 404 });
    const req = new NextRequest('http://localhost/api/assistant/messages/123/stream');
    const res = await GET(req, { params: Promise.resolve({ id: '123' }) });
    expect(res.status).toBe(403);
    expect(mockGwFetch).toHaveBeenCalledWith('/v1/chat/turn/123/live', {}, 'u1');
    expect(mockRedis.get).not.toHaveBeenCalled();
  });

  it("200 with text/event-stream when the turn is the caller's", async () => {
    (getSession as any).mockResolvedValue({ user_id: 'u1' });
    mockGwFetch.mockResolvedValue({ ok: true, status: 200 });
    // Return a done event so the stream loop terminates cleanly
    mockRedis.xread.mockResolvedValue([
      ['imperal:chat:stream:123', [
        ['1-1', ['seq', '1', 'type', 'done', 'data', '{"content":"hi"}']],
      ]],
    ]);
    const req = new NextRequest('http://localhost/api/assistant/messages/123/stream');
    const res = await GET(req, { params: Promise.resolve({ id: '123' }) });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/event-stream');
    expect(res.headers.get('cache-control')).toContain('no-cache');
  });
});
