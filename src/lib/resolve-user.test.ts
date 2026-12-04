import { describe, it, expect, vi, beforeEach } from 'vitest'

const gwGet = vi.fn()
vi.mock('./auth-gateway', () => ({ gwGet: (...a: unknown[]) => gwGet(...a) }))

import { getImperalId } from './resolve-user'

describe('getImperalId', () => {
  beforeEach(() => gwGet.mockReset())

  it('uses the session id when it has one', async () => {
    expect(await getImperalId({ imperal_id: 'imp_x', email: 'a@x.com' } as never)).toBe('imp_x')
    expect(gwGet).not.toHaveBeenCalled()
  })

  it('never takes another user whose email only contains this one', async () => {
    gwGet.mockResolvedValue({ items: [{ email: 'aa@x.com', imperal_id: 'imp_other' }] })
    expect(await getImperalId({ email: 'a@x.com' } as never)).toBeNull()
  })

  it('takes the exact email match, case-insensitive', async () => {
    gwGet.mockResolvedValue({ items: [
      { email: 'aa@x.com', imperal_id: 'imp_other' },
      { email: 'A@X.com', imperal_id: 'imp_me' },
    ] })
    expect(await getImperalId({ email: 'a@x.com' } as never)).toBe('imp_me')
  })
})
