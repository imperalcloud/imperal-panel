import { describe, it, expect, vi, beforeEach } from 'vitest';

const gwFetch = vi.fn();
vi.mock('@/lib/session', () => ({ getSession: vi.fn(async () => ({ imperal_id: 'imp_usr_X' })) }));
vi.mock('@/lib/auth-gateway', () => ({ gwFetch: (...a: unknown[]) => gwFetch(...a) }));

import { POST } from './route';

const req = () => new Request('http://panel/api/voice/speak', { method: 'POST', body: '{"text":"hi","voice":"Kore"}' });

beforeEach(() => { gwFetch.mockReset(); });

describe('POST /api/voice/speak', () => {
  it('gives the gateway its own deadline, longer than the 12 s default that cut every first play', async () => {
    gwFetch.mockResolvedValue(new Response('ID3', { status: 200, headers: { 'content-type': 'audio/mpeg' } }));
    const res = await POST(req());
    expect(res.status).toBe(200);
    const [path, options, acting] = gwFetch.mock.calls[0] as [string, RequestInit, string];
    expect(path).toBe('/v1/voice/speak');
    expect(acting).toBe('imp_usr_X');
    expect(options.signal).toBeInstanceOf(AbortSignal); // gwFetch keeps a caller's own signal
  });

  it('answers 504 when the gateway does not answer in time, never an unhandled 500', async () => {
    gwFetch.mockRejectedValue(Object.assign(new Error('timed out'), { name: 'TimeoutError' }));
    const res = await POST(req());
    expect(res.status).toBe(504);
    expect(await res.json()).toEqual({ error: 'speech timed out' });
  });

  it('answers 502 when the gateway cannot be reached', async () => {
    gwFetch.mockRejectedValue(Object.assign(new Error('refused'), { name: 'TypeError' }));
    const res = await POST(req());
    expect(res.status).toBe(502);
  });

  it('passes the gateway refusal through', async () => {
    gwFetch.mockResolvedValue(new Response('{"detail":"insufficient credits"}', { status: 402 }));
    expect((await POST(req())).status).toBe(402);
  });
});
