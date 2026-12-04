import { test } from '@playwright/test';
import { captureAllThemes } from './fixtures';

test.describe('Login surface — visual regression', () => {
  test('captures all three themes', async ({ page }) => {
    await captureAllThemes(page, '/login', 'login');
  });
});
