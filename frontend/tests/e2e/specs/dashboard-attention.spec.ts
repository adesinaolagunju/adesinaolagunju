import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Dashboard: Recently edited reads the real audit shape; the scheduled and private-image reasons appear, and clear when the article is unpublished. */
test("recent edits use the audit shape; scheduled and private-image attention items appear and clear", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/dashboard");
  await expect(page.getByRole("heading", { name: "Recently edited" })).toBeVisible();
  await expect(page.getByText("Profile updated")).toBeVisible();
  await expect(page.getByText("fixture-owner")).toBeVisible();

  // Group headings carry a count, for example "Scheduled (1)"; each item shows its title and a Fix link.
  await expect(page.getByRole("heading", { name: /^Scheduled \(/ })).toBeVisible();
  await expect(page.getByText("Scheduled fixture article").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Private images in use/ })).toBeVisible();
  await expect(page.getByText("Private image fixture article").first()).toBeVisible();

  for (const id of [2, 3]) {
    await page.goto(`/admin/insights/${id}`);
    await page.getByRole("button", { name: "Unpublish", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Unpublish", exact: true }).click();
    // Unpublished: the primary action in the editor bar reads Publish again.
    await expect(page.getByRole("toolbar", { name: "Editor actions" }).getByRole("button", { name: "Publish", exact: true })).toBeVisible();
  }

  await page.goto("/admin/dashboard");
  await expect(page.getByRole("heading", { name: /^Scheduled \(/ })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /^Private images in use/ })).toHaveCount(0);
});
