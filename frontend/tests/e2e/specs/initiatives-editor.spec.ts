import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Initiatives: change the stage of the fixture initiative, save, and see its badge update on /initiatives. */
test("change an initiative's stage and see the badge update on /initiatives", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/initiatives");
  await page.getByRole("button", { name: "Fixture initiative", exact: true }).click();
  await page.getByLabel(/^Stage/).selectOption("active");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true }).first()).toBeVisible();

  await page.goto("/initiatives");
  await expect(page.locator('[data-stage="active"]').first()).toHaveText("Active");
  await expect(page.locator('[data-stage="experiment"]')).toHaveCount(0);
});
