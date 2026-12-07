import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Contact and display: switching the résumé download link off hides it on /experience, and on shows it again. */
test("the résumé download link follows the Show download link switch", async ({ page }) => {
  await signIn(page);
  await page.goto("/experience");
  await expect(page.getByRole("link", { name: "Download résumé (PDF)" })).toHaveCount(1);

  await page.goto("/admin/profile");
  const download = page.getByRole("switch", { name: /Show download link/ });
  await download.uncheck();
  await page.getByRole("button", { name: "Save contact and display" }).click();
  await expect(page.getByText("Contact and display saved.").first()).toBeVisible();
  await page.goto("/experience");
  await expect(page.getByRole("link", { name: "Download résumé (PDF)" })).toHaveCount(0);

  await page.goto("/admin/profile");
  await page.getByRole("switch", { name: /Show download link/ }).check();
  await page.getByRole("button", { name: "Save contact and display" }).click();
  await expect(page.getByText("Contact and display saved.").first()).toBeVisible();
  await page.goto("/experience");
  await expect(page.getByRole("link", { name: "Download résumé (PDF)" })).toHaveCount(1);
});
