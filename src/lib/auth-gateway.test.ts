/**
 * Tests for `gwFetch` header construction, focused on AA-FU-4
 * (X-Acting-User propagation to auth-gw `/v1/confirmations/*`).
 */
import { describe, it, expect, beforeEach, afterEach, vi, beforeAll } from 'vitest';

// `auth-gateway.ts` reads AUTH_SERVICE_TOKEN at module-init via IIFE and throws
// if missing, env MUST be set before the module loads.
process.env.AUTH_SERVICE_TOKEN = 'test-service-token';
process.env.AUTH_GATEWAY_URL = 'http://test.local';

let gwFetch: typeof import('./auth-gateway').gwFetch;

beforeAll(async () => {
  ({ gwFetch } = await import('./auth-gateway'));
});

describe('gwFetch', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const originalFetch = global.fetch;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  function headersOf(callIdx = 0): Record<string, string> {
    return fetchMock.mock.calls[callIdx][1].headers as Record<string, string>;
  }

  it('always sends X-Service-Token', async () => {
    await gwFetch('/v1/test');
    expect(headersOf()['X-Service-Token']).toBe('test-service-token');
  });

  it('does NOT send X-Acting-User when actingUser arg is omitted', async () => {
    await gwFetch('/v1/test');
    expect(headersOf()['X-Acting-User']).toBeUndefined();
  });

  it('sends X-Acting-User when actingUser arg is provided', async () => {
    await gwFetch(
      '/v1/confirmations/c123/confirm',
      { method: 'POST', body: '{}' },
      'imp_usr_alice',
    );
    expect(headersOf()['X-Acting-User']).toBe('imp_usr_alice');
  });

  it('does NOT send X-Acting-User when actingUser is empty string', async () => {
    await gwFetch('/v1/test', {}, '');
    expect(headersOf()['X-Acting-User']).toBeUndefined();
  });

  it('preserves X-Service-Token + adds X-Acting-User together', async () => {
    await gwFetch(
      '/v1/confirmations/c456/cancel',
      { method: 'POST', body: '{}' },
      'imp_usr_bob',
    );
    const h = headersOf();
    expect(h['X-Service-Token']).toBe('test-service-token');
    expect(h['X-Acting-User']).toBe('imp_usr_bob');
  });

  it('sets Content-Type when body is present', async () => {
    await gwFetch('/v1/test', { method: 'POST', body: '{}' });
    expect(headersOf()['Content-Type']).toBe('application/json');
  });
});
