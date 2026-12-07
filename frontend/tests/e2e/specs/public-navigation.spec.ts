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

