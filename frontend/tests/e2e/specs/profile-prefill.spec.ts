import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** The Profile form opens with the saved text, even though the profile list only returns a summary. */
test("profile basics open filled with the saved values", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/profile");
  await expect(page.getByLabel("Display name")).toHaveValue("Fixture author");
  await expect(page.getByLabel("Headline")).toHaveValue("Fixture headline");
  await expect(page.getByLabel("Short bio")).toHaveValue("Fixture biography.");
});
