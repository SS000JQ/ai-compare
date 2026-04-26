import { test, expect } from "@playwright/test";
test("home renders title", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("text=Compare")).toBeVisible();
});
