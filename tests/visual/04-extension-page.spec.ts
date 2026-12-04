import { test } from "@playwright/test";
import { captureAllThemesAuthenticated } from "./fixtures";

test.describe("ExtensionPage surface — visual regression", () => {
  test("captures all three themes", async ({ page }) => {
    await captureAllThemesAuthenticated(page, "/ext/sharelock-v2", "extension-page");
  });
});
