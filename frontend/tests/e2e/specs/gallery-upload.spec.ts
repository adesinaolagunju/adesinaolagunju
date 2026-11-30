import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);

test("a synthetic image upload becomes a published gallery entry", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/gallery");
  await expect(page.getByRole("heading", { name: "Gallery management" })).toBeVisible();

  await page.getByRole("button", { name: "Choose or upload image" }).click();
  const media = page.locator("dialog[open]");
  await media.locator('input[name="file"]').setInputFiles({ name: "fixture.png", mimeType: "image/png", buffer: tinyPng });
  await media.locator('input[name="alt"]').fill("E2E uploaded fixture");
  await media.locator('select[name="visibility"]').selectOption("public");
  await media.getByRole("button", { name: "Upload or retry" }).click();
  await expect(media.getByText("Upload complete.")).toBeVisible();
  const uploaded = media.locator("li").filter({ hasText: "Uploaded fixture image" });
  await expect(uploaded).toBeVisible();
  await uploaded.getByRole("button", { name: "Select" }).click();

  const title = `E2E photograph ${Date.now().toString(36)}`;
  const slug = title.toLowerCase().replaceAll(" ", "-");
  const draft = page.locator("form").filter({ has: page.locator('textarea[name="story"]') });
  await draft.locator('input[name="title"]').fill(title);
  await draft.locator('input[name="slug"]').fill(slug);
  await draft.locator('input[name="alt"]').fill("E2E uploaded fixture");
  await draft.locator('input[name="caption"]').fill("Isolated fixture caption.");
  await draft.locator('input[name="consent"]').check();
  await draft.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByText("Draft created.")).toBeVisible();

  const entry = page.locator("li").filter({ hasText: title });
  await entry.getByRole("checkbox").check();
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Publish selected" }).click();
  await expect(page.getByText("Published.")).toBeVisible();

  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "Gallery" })).toBeVisible();
  await expect(page.getByRole("link").filter({ hasText: title }).first()).toBeVisible();
});
