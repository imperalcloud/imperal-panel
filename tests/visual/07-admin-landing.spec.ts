import { test } from "@playwright/test";
import { captureAllThemesAuthenticated } from "./fixtures";

test.describe("Admin-landing surface — visual regression", () => {
  test("captures all three themes", async ({ page }) => {
    await captureAllThemesAuthenticated(page, "/ext/admin", "admin-landing");
  });
});
