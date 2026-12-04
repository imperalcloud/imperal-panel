import { describe, it, expect, vi, beforeEach } from 'vitest';

// Stage B3: the panel's hub chat is the user's active conversation in the
// Tenant Vault, reached only through the gateway -- no Redis, no Registry.
const mockGwFetch = vi.hoisted(() => vi.fn());
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/auth-gateway', () => ({ gwFetch: mockGwFetch }));
vi.mock('@/lib/action-quota', () => ({ checkActionQuota: vi.fn().mockResolvedValue({ allowed: true }), quotaErrorMessage: () => '' }));
vi.mock('ioredis', () => { throw new Error('the hub chat route must not touch Redis'); });

import { GET, POST } from './route';
import { NextRequest } from 'next/server';
import { getSession } from '@/lib/session';

function post(body: unknown) {
  return new NextRequest('http://localhost/api/assistant/messages', { method: 'POST', body: JSON.stringify(body) });
}

describe('/api/assistant/messages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getSession as any).mockResolvedValue({ user_id: 'imp_usr_1', imperal_id: 'imp_usr_1' });
  });

  it('POST sends the turn through the gateway and returns its ids', async () => {
    mockGwFetch.mockResolvedValue({ ok: true, json: () => Promise.resolve({ message_id: 'msg_u', assistant_message_id: 'msg_a' }) });
    const res = await POST(post({ content: 'hello', context: { attachments: [{ file_id: 'f1', name: 'a.txt' }] } }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message_id: 'msg_u', assistant_message_id: 'msg_a', status: 'processing' });
    const [path, opts, acting] = mockGwFetch.mock.calls[0];
    expect(path).toBe('/v1/chat/send');
    expect(JSON.parse(opts.body)).toEqual({ text: 'hello', surface: 'web-panel', attachments: [{ file_id: 'f1', name: 'a.txt' }] });
    expect(acting).toBe('imp_usr_1');
  });

  it('GET reads the active conversation (with the per-app turns, as the hub window shows them)', async () => {
    mockGwFetch.mockResolvedValue({ ok: true, json: () => Promise.resolve({ messages: [{ id: 'm1', role: 'user', content: 'x' }] }) });
    const res = await GET(new NextRequest('http://localhost/api/assistant/messages'));
    expect(await res.json()).toEqual([{ id: 'm1', role: 'user', content: 'x' }]);
    expect(mockGwFetch.mock.calls[0][0]).toBe('/v1/chat/messages?include_apps=true&limit=200');
    expect(mockGwFetch.mock.calls[0][2]).toBe('imp_usr_1');
  });
});
