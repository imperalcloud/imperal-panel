import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/auth-gateway', () => ({
  gwGet: vi.fn(),
}));

import { gwGet } from '@/lib/auth-gateway';
import { resolveAgencyForRender } from './get-agency';

const mockedGwGet = vi.mocked(gwGet);

const USER_AGENCY = {
  agency_id: 'user-agency',
  display_name: 'User Agency',
  domain: null,
  settings: null,
  theme: {
    colors: { primary: { light: '#003366', dark: '#4a90e2' } },
    density: 'default',
    radius: 'default',
  },
};

const OVERRIDE_THEME = {
  colors: { primary: { light: '#1b4332', dark: '#52b788' } },
  density: 'compact',
  radius: 'sharp',
};

const OVERRIDE_AGENCY = {
  agency_id: 'test-federal',
  display_name: 'Test Federal',
  domain: null,
  settings: null,
  theme: OVERRIDE_THEME,
};

describe('resolveAgencyForRender', () => {
  const origEnv = process.env.IMPERAL_ALLOW_THEME_OVERRIDE;

  beforeEach(() => {
    mockedGwGet.mockReset();
  });

  afterEach(() => {
    if (origEnv === undefined) delete process.env.IMPERAL_ALLOW_THEME_OVERRIDE;
    else process.env.IMPERAL_ALLOW_THEME_OVERRIDE = origEnv;
  });

  it('returns user agency unchanged when env flag is off', async () => {
    delete process.env.IMPERAL_ALLOW_THEME_OVERRIDE;
    mockedGwGet
      .mockResolvedValueOnce({ agency_id: 'user-agency' }) // /v1/users/{id}
      .mockResolvedValueOnce(USER_AGENCY);                  // /v1/agencies/user-agency
    const res = await resolveAgencyForRender('imp_usr_x', 'test-federal');
    expect(res.theme).toEqual(USER_AGENCY.theme);
    expect(res.agency_id).toBe('user-agency');
  });

  it('returns user agency unchanged when override cookie is absent', async () => {
    process.env.IMPERAL_ALLOW_THEME_OVERRIDE = 'true';
    mockedGwGet
      .mockResolvedValueOnce({ agency_id: 'user-agency' })
      .mockResolvedValueOnce(USER_AGENCY);
    const res = await resolveAgencyForRender('imp_usr_x', null);
    expect(res.theme).toEqual(USER_AGENCY.theme);
  });

  it('swaps only the theme when flag is on and override agency exists', async () => {
    process.env.IMPERAL_ALLOW_THEME_OVERRIDE = 'true';
    mockedGwGet
      .mockResolvedValueOnce({ agency_id: 'user-agency' }) // user lookup
      .mockResolvedValueOnce(USER_AGENCY)                  // user agency
      .mockResolvedValueOnce(OVERRIDE_AGENCY);             // override agency
    const res = await resolveAgencyForRender('imp_usr_x', 'test-federal');
    expect(res.theme).toEqual(OVERRIDE_THEME);
    expect(res.agency_id).toBe('user-agency');      // unchanged
    expect(res.display_name).toBe('User Agency');    // unchanged
  });

  it('falls back to user agency when override agency is not found', async () => {
    process.env.IMPERAL_ALLOW_THEME_OVERRIDE = 'true';
    mockedGwGet
      .mockResolvedValueOnce({ agency_id: 'user-agency' })
      .mockResolvedValueOnce(USER_AGENCY)
      .mockResolvedValueOnce(null); // override not found
    const res = await resolveAgencyForRender('imp_usr_x', 'nonexistent');
    expect(res.theme).toEqual(USER_AGENCY.theme);
  });
});
