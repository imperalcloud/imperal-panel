import { test } from "@playwright/test";
import { captureAllThemesAuthenticated } from "./fixtures";

test.describe("Chat surface — visual regression", () => {
  test("captures all three themes", async ({ page }) => {
    await captureAllThemesAuthenticated(page, "/assistant", "chat");
  });
});
