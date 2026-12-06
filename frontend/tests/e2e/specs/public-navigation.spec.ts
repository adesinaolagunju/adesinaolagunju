import { expect, test } from "@playwright/test";

test("public navigation exposes only configured links and tracks the active page", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("link", { name: "About" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Insights" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Gallery" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Contact" })).toBeVisible();
  await expect(page.locator('a[href^="/admin"]')).toHaveCount(0);

  await nav.getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.getByRole("link", { name: "About", exact: true }).first()).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Fixture biography.").first()).toBeVisible();
});

test("mobile navigation closes on Escape and restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const menu = page.locator("details.public-mobile-nav");
  const summary = menu.locator("summary");
  await expect(summary).toHaveAttribute("aria-label", "Menu, open navigation");
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveJSProperty("open", true);
  await expect(summary).toHaveAttribute("aria-label", "Menu, close navigation");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveJSProperty("open", false);
  await expect(summary).toBeFocused();
});
