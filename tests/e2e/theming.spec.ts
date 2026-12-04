/**
 * E2E smoke for agency theming + mode toggle.
 *
 * NOT YET EXECUTED in CI — @playwright/test is not a devDep per spec
 * criterion 'zero new packages' in PR-1. Ship the tests alongside the
 * feature so they run as soon as Playwright is wired.
 *
 * Assumes a seeded "test-federal" agency with primary light=#003366,
 * primary dark=#4a90e2 and a fixture user test-federal-user@example.com.
 */
import { test, expect } from '@playwright/test';

test.describe('Agency theming', () => {
  test('agency primary color applied on login', async ({ page }) => {
    await page.goto('/login');
    await page.fill('[name="email"]', 'test-federal-user@example.com');
    await page.fill('[name="password"]', 'test-pass');
    await page.click('button[type="submit"]');
    await page.waitForURL('/assistant');
    await page.waitForLoadState('networkidle');

    const primary = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--imp-color-primary').trim(),
    );
    expect(primary.toLowerCase()).toBe('#003366');
  });

  test('toggle dark mode swaps primary to dark value', async ({ page }) => {
    await page.goto('/assistant');
    await page.waitForLoadState('networkidle');

    await page.getByRole('radio', { name: 'Set theme: Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    const primary = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--imp-color-primary').trim(),
    );
    expect(primary.toLowerCase()).toBe('#4a90e2');
  });

  test('theme mode persists after reload', async ({ page }) => {
    await page.goto('/assistant');
    await page.getByRole('radio', { name: 'Set theme: Light' }).click();
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });
});
