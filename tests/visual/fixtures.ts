/**
 * Visual-regression fixture: renders a page under three theme conditions.
 * Each spec in tests/visual/**.spec.ts calls `captureAllThemes(page, route, prefix)`.
 *
 * Theme conditions:
 *   - default-light: no agency override, imp_theme_mode=light
 *   - default-dark:  no agency override, imp_theme_mode=dark
 *   - test-federal:  seeded agency fixture with a deliberately high-contrast
 *                    palette (see scripts/seed-test-federal-theme.sh)
 *
 * Baselines in tests/visual/*-snapshots/ are frozen; changes require a
 * reviewer-acknowledged `--update-snapshots` pass.
 */

import { type Page, expect } from "@playwright/test";
import { createAdminSession, destroySession } from "./session-fixture";

export const THEMES = ["default-light", "default-dark", "test-federal"] as const;
export type Theme = (typeof THEMES)[number];

export async function setTheme(page: Page, theme: Theme) {
  // Always use the configured base URL for cookies -- page.url() is "about:blank"
  // on the first call (blank page) and would cause Playwright to reject addCookies.
  const baseURL = process.env.PANEL_BASE_URL || "http://localhost:3030";

  if (theme === "default-light") {
    await page.context().addCookies([
      { name: "imp_theme_mode", value: "light", url: baseURL },
    ]);
  } else if (theme === "default-dark") {
    await page.context().addCookies([
      { name: "imp_theme_mode", value: "dark", url: baseURL },
    ]);
  } else {
    // test-federal: agency override cookie + light mode (dark is covered by default-dark)
    await page.context().addCookies([
      { name: "imp_theme_mode", value: "light", url: baseURL },
      { name: "imp_agency_override", value: "test-federal", url: baseURL },
    ]);
  }
}

export async function captureAllThemes(page: Page, route: string, snapshotPrefix: string) {
  for (const theme of THEMES) {
    await setTheme(page, theme);
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    // Allow fonts + CSS vars to settle before screenshot.
    await page.waitForTimeout(100);
    await expect(page).toHaveScreenshot(`${snapshotPrefix}-${theme}.png`, {
      maxDiffPixelRatio: 0.003, // 0.3% — conservative, accounts for font anti-alias noise
      fullPage: true,
    });
  }
}

/**
 * Like `captureAllThemes` but also seeds an admin `__sl_session` cookie so
 * routes behind authentication render their real content.
 *
 * Session is created once per call, reused across the 3 theme captures,
 * and destroyed at the end. If any capture throws, cleanup still runs.
 *
 * Background-service interception:
 *   - `/api/events/stream` (SSE) — aborted: prevents networkidle from hanging.
 *     The browser reconnects after ~3 s, well after the screenshot is taken.
 *   - `/api/extensions/**` (POST) — stubbed with empty JSON: extension pages
 *     fire usePanelDiscovery which fans out up to 11 parallel gateway calls.
 *     Without the stub those calls hit the real Auth Gateway, time out, and
 *     cause the test to exceed its 30-second budget.
 *   - `/api/placeholder-monitors` (GET) — stubbed: fans out to Registry + Gateway.
 *   - `/api/processes` (GET) — stubbed: hits Gateway internal process endpoint.
 * The stubs return the minimal shape each consumer expects; theme CSS renders
 * regardless of content, so baselines are valid visual-regression targets.
 */
export async function captureAllThemesAuthenticated(
  page: Page,
  route: string,
  snapshotPrefix: string,
): Promise<void> {
  const baseURL = process.env.PANEL_BASE_URL || "http://localhost:3030";
  const session = await createAdminSession();

  // ── Intercept background service calls that would block networkidle ── #
  // 1. SSE stream — abort so it does not count as an in-flight request.
  await page.route("**/api/events/stream**", (r) => r.abort());

  // 2. Extension panel-discovery POST calls — stub with empty panel response.
  await page.route("**/api/extensions/**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "ok", data: null }),
    })
  );

  // 3. Placeholder monitors — stub with empty list.
  await page.route("**/api/app-monitors**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ extensions: [], rules: [] }),
    })
  );

  // 4. Process list — stub with empty array.
  await page.route("**/api/processes**", (r) =>
    r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    })
  );

  try {
    await page.context().addCookies([
      { name: "__sl_session", value: session.token, url: baseURL },
    ]);
    await captureAllThemes(page, route, snapshotPrefix);
  } finally {
    await destroySession(session.token);
    // Remove intercepts so subsequent test contexts are unaffected.
    await page.unroute("**/api/events/stream**");
    await page.unroute("**/api/extensions/**");
    await page.unroute("**/api/app-monitors**");
    await page.unroute("**/api/processes**");
  }
}
