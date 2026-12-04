import { describe, it, expect, vi, beforeEach } from 'vitest';

// Stage B3: a per-app chat is the app-tagged part of the active conversation,
// sent and read through the gateway.
const mockGwFetch = vi.hoisted(() => vi.fn());
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }));
vi.mock('@/lib/auth-gateway', () => ({ gwFetch: mockGwFetch }));
vi.mock('@/lib/action-quota', () => ({ checkActionQuota: vi.fn().mockResolvedValue({ allowed: true }), quotaErrorMessage: () => '' }));
vi.mock('ioredis', () => { throw new Error('the ext chat route must not touch Redis'); });

import { GET, POST } from './route';
import { NextRequest } from 'next/server';
import { getSession } from '@/lib/session';

const params = { params: Promise.resolve({ extId: 'notes' }) };

describe('/api/ext/[extId]/messages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getSession as any).mockResolvedValue({ user_id: 'imp_usr_1', imperal_id: 'imp_usr_1' });
  });

  it('POST sends the turn tagged with its app', async () => {
    mockGwFetch.mockResolvedValue({ ok: true, json: () => Promise.resolve({ message_id: 'u', assistant_message_id: 'a' }) });
    const res = await POST(new NextRequest('http://localhost/api/ext/notes/messages', {
      method: 'POST', body: JSON.stringify({ content: 'note this' }) }), params);
    expect(res.status).toBe(200);
    const [path, opts] = mockGwFetch.mock.calls[0];
    expect(path).toBe('/v1/chat/send');
    expect(JSON.parse(opts.body)).toEqual({ text: 'note this', surface: 'web-panel', ext_id: 'notes', attachments: [] });
  });

  it("GET reads the app's view of the conversation", async () => {
    mockGwFetch.mockResolvedValue({ ok: true, json: () => Promise.resolve([{ id: 'm', ext_id: 'notes' }]) });
    const res = await GET(new NextRequest('http://localhost/api/ext/notes/messages'), params);
    expect(await res.json()).toEqual([{ id: 'm', ext_id: 'notes' }]);
    expect(mockGwFetch.mock.calls[0][0]).toBe('/v1/apps/notes/sessions/imp_usr_1/messages');
  });
});
