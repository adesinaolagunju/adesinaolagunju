import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

test("admin sign in reaches the studio and rejected credentials stay on login", async ({ page }) => {
  await page.goto("/admin");
  await page.getByLabel("Username").fill("fixture-admin");
  await page.getByLabel("Password").fill("wrong-fixture-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Unable to sign in", { exact: false })).toBeVisible();
  await expect(page).toHaveURL(/\/admin$/);

  await signIn(page);
  await expect(page.getByText("Overview").first()).toBeVisible();
});
