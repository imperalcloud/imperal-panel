import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetSession = vi.fn();
const mockGwFetch = vi.fn();

vi.mock('@/lib/session', () => ({
  getSession: (...args: unknown[]) => mockGetSession(...args),
}));

vi.mock('@/lib/resolve-user', () => ({
  getImperalId: async (session: { imperal_id?: string } | null) => session?.imperal_id ?? null,
}));

vi.mock('@/lib/auth-gateway', () => ({
  gwFetch: (...args: unknown[]) => mockGwFetch(...args),
  GatewayTimeoutError: class GatewayTimeoutError extends Error {
    constructor(public path: string, public ms: number) {
      super(`gateway timeout ${path}`);
      this.name = 'GatewayTimeoutError';
    }
  },
}));

import { GET, PUT, DELETE } from './route';
import { DELETE as DELETE_KEY } from './keys/[provider]/route';
import { GET as GET_MODELS } from './models/route';
import { POST as POST_TEST } from './test/route';
import { POST as POST_OAUTH_START } from './oauth/openrouter/start/route';
import { POST as POST_OAUTH_EXCHANGE } from './oauth/openrouter/exchange/route';

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('BYOLLM v3 panel proxy routes (/api/settings/llm/*)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetSession.mockResolvedValue({
      imperal_id: 'user_alice',
      user_id: 'user_alice',
      tenant_id: 'tenant_a',
      role: 'user',
    });
  });

  it('returns 401 when unauthenticated', async () => {
    mockGetSession.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(mockGwFetch).not.toHaveBeenCalled();
  });

  it('GET /api/settings/llm forwards to /v1/me/llm with X-Acting-User and never touches ext_store', async () => {
    const payload = {
      enabled: true,
      fallback_mode: 'platform',
      providers: { openrouter: { has_key: true, auth_mode: 'oauth_pkce' } },
      models: {
        main_model: { provider: 'openrouter', model: 'anthropic/claude-sonnet-4', reasoning_effort: 'auto' },
        fast_model: { provider: '', model: '', reasoning_effort: 'auto' },
        reasoning_model: { provider: '', model: '', reasoning_effort: 'high' },
        answer_checker: { mode: 'platform', provider: '', model: '', reasoning_effort: 'auto', verified_structured_output: false },
      },
    };
    mockGwFetch.mockResolvedValue(makeJsonResponse(payload, 200));

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(payload);
    expect(mockGwFetch).toHaveBeenCalledTimes(1);
    expect(mockGwFetch).toHaveBeenCalledWith(
      '/v1/me/llm',
      expect.objectContaining({ method: 'GET' }),
      'user_alice',
    );
  });

  it('PUT /api/settings/llm forwards payload to /v1/me/llm with acting user', async () => {
    mockGwFetch.mockResolvedValue(makeJsonResponse({ enabled: true, fallback_mode: 'error' }, 200));
    const req = new NextRequest('https://panel.imperal.io/api/settings/llm', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: true, fallback_mode: 'error' }),
    });

    const res = await PUT(req);
    expect(res.status).toBe(200);
    expect(mockGwFetch).toHaveBeenCalledWith(
      '/v1/me/llm',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ enabled: true, fallback_mode: 'error' }),
      }),
      'user_alice',
    );
  });

  it('PUT /api/settings/llm rejects malformed JSON with 400', async () => {
    const req = new NextRequest('https://panel.imperal.io/api/settings/llm', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{not-json',
    });
    const res = await PUT(req);
    expect(res.status).toBe(400);
    expect(mockGwFetch).not.toHaveBeenCalled();
  });

  it('DELETE /api/settings/llm forwards full reset to /v1/me/llm', async () => {
    mockGwFetch.mockResolvedValue(makeJsonResponse({ ok: true, config: { enabled: false } }, 200));
    const res = await DELETE();
    expect(res.status).toBe(200);
    expect(mockGwFetch).toHaveBeenCalledWith(
      '/v1/me/llm',
      expect.objectContaining({ method: 'DELETE' }),
      'user_alice',
    );
  });

  it('DELETE /api/settings/llm/keys/[provider] validates provider slug against path traversal', async () => {
    const req = new NextRequest('https://panel.imperal.io/api/settings/llm/keys/bad', { method: 'DELETE' });
    const badRes = await DELETE_KEY(req, { params: Promise.resolve({ provider: '../admin' }) });
    expect(badRes.status).toBe(400);
    expect(mockGwFetch).not.toHaveBeenCalled();

    mockGwFetch.mockResolvedValue(makeJsonResponse({ ok: true, provider: 'groq', config: { enabled: false } }, 200));
    const okRes = await DELETE_KEY(req, { params: Promise.resolve({ provider: 'groq' }) });
    expect(okRes.status).toBe(200);
    expect(mockGwFetch).toHaveBeenCalledWith(
      '/v1/me/llm/keys/groq',
      expect.objectContaining({ method: 'DELETE' }),
      'user_alice',
    );
  });

  it('GET /api/settings/llm/models forwards only allow-listed query params', async () => {
    mockGwFetch.mockResolvedValue(makeJsonResponse({ models: [], total: 0 }, 200));
    const req = new NextRequest(
      'https://panel.imperal.io/api/settings/llm/models?provider=openrouter&slot=main_model&refresh=1&user_id=spoofed',
    );
    const res = await GET_MODELS(req);
    expect(res.status).toBe(200);
    const calledPath = mockGwFetch.mock.calls[0][0] as string;
    expect(calledPath).toContain('/v1/me/llm/models?');
    expect(calledPath).toContain('provider=openrouter');
    expect(calledPath).toContain('slot=main_model');
    expect(calledPath).toContain('refresh=1');
    expect(calledPath).not.toContain('user_id');
    expect(calledPath).not.toContain('spoofed');
  });

  it('POST /api/settings/llm/test forwards to /v1/me/llm/test with acting user', async () => {
    mockGwFetch.mockResolvedValue(makeJsonResponse({ ok: true, provider: 'groq', latency_ms: 120 }, 200));
    const req = new NextRequest('https://panel.imperal.io/api/settings/llm/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'groq', check_structured_output: true }),
    });
    const res = await POST_TEST(req);
    expect(res.status).toBe(200);
    expect(mockGwFetch).toHaveBeenCalledWith(
      '/v1/me/llm/test',
      expect.objectContaining({ method: 'POST' }),
      'user_alice',
    );
  });

  it('OpenRouter OAuth start forces panel surface and exchange validates code + state', async () => {
    mockGwFetch.mockResolvedValueOnce(
      makeJsonResponse({ authorize_url: 'https://openrouter.ai/auth?state=s1', state: 's1', expires_in: 600 }, 200),
    );
    const startReq = new NextRequest('https://panel.imperal.io/api/settings/llm/oauth/openrouter/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ surface: 'desktop' }),
    });
    const startRes = await POST_OAUTH_START(startReq);
    expect(startRes.status).toBe(200);
    const sentBody = JSON.parse(mockGwFetch.mock.calls[0][1].body as string);
    expect(sentBody.surface).toBe('panel');

    const badExReq = new NextRequest('https://panel.imperal.io/api/settings/llm/oauth/openrouter/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: '', state: '' }),
    });
    const badExRes = await POST_OAUTH_EXCHANGE(badExReq);
    expect(badExRes.status).toBe(400);

    mockGwFetch.mockResolvedValueOnce(makeJsonResponse({ ok: true, provider: 'openrouter', models_count: 15 }, 200));
    const okExReq = new NextRequest('https://panel.imperal.io/api/settings/llm/oauth/openrouter/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'abc123', state: 'st456' }),
    });
    const okExRes = await POST_OAUTH_EXCHANGE(okExReq);
    expect(okExRes.status).toBe(200);
    expect(mockGwFetch).toHaveBeenLastCalledWith(
      '/v1/me/llm/oauth/openrouter/exchange',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ code: 'abc123', state: 'st456' }),
      }),
      'user_alice',
    );
  });
});
