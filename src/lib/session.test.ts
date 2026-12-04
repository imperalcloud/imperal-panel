import { describe, it, expect, vi, beforeEach } from 'vitest';

// deactivated session check (2026-10-10 audit): the background role sync must
// drop a panel session whose account is deactivated (is_active=false) or gone
// (404). Before the fix it synced the role and kept serving the session.

const store = new Map<string, string>();
let cookieToken = '';

vi.mock('ioredis', () => ({
  default: class {
    async get(k: string) { return store.get(k) ?? null; }
    async set(k: string, v: string) { store.set(k, v); return 'OK'; }
    async del(k: string) { return store.delete(k) ? 1 : 0; }
    async expire() { return 1; }
  },
}));
vi.mock('@/lib/redis', () => ({ redisAuth: () => ({ password: 'test' }) }));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (cookieToken ? { value: cookieToken } : undefined) }),
}));
vi.mock('react', async (orig) => ({ ...(await orig<object>()), cache: (fn: unknown) => fn }));

const flush = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); };

function seed(token: string, extra: Record<string, unknown> = {}) {
  cookieToken = token;
  store.set(`imperal:sess:${token}`, JSON.stringify({
    imperal_id: 'imp_usr_test', user_id: 1, role: 'user', scopes: ['a'], attributes: {},
    _role_synced_at: 0, ...extra,
  }));
}

function gateway(status: number, body: unknown = {}) {
  globalThis.fetch = vi.fn(async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
}

describe('panel session role sync', () => {
  beforeEach(() => {
    store.clear();
    process.env.IMPERAL_SERVICE_TOKEN = 'svc';
  });

  it('drops the session when the account is deactivated', async () => {
    const { getSession } = await import('./session');
    seed('tok-inactive');
    gateway(200, { role: 'user', scopes: ['a'], attributes: {}, is_active: false });
    await getSession();
    await flush();
    expect(store.has('imperal:sess:tok-inactive')).toBe(false);
  });

  it('drops the session when the account no longer exists', async () => {
    const { getSession } = await import('./session');
    seed('tok-gone');
    gateway(404, { detail: 'User not found' });
    await getSession();
    await flush();
    expect(store.has('imperal:sess:tok-gone')).toBe(false);
  });

  it('keeps an active session and records the sync', async () => {
    const { getSession } = await import('./session');
    seed('tok-active');
    gateway(200, { role: 'user', scopes: ['a'], attributes: {}, is_active: true });
    await getSession();
    await flush();
    const raw = store.get('imperal:sess:tok-active');
    expect(raw).toBeDefined();
    expect(JSON.parse(raw!)._role_synced_at).toBeGreaterThan(0);
  });

  it('keeps the session on a gateway error (no mass logout on a blip)', async () => {
    const { getSession } = await import('./session');
    seed('tok-blip');
    gateway(503);
    await getSession();
    await flush();
    expect(store.has('imperal:sess:tok-blip')).toBe(true);
  });
});
