import { expect, test } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { signIn } from "../helpers/studio";

/** Writes the phase 6b screenshots into report/70-current-state-audit/assets/phase-6b/. Runs with CAPTURE_6B=1. */
const out = path.resolve(__dirname, "..", "..", "..", "..", "report", "70-current-state-audit", "assets", "phase-6b");
const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");

test.skip(process.env.CAPTURE_6B !== "1", "screenshots are captured on request (CAPTURE_6B=1)");
test.setTimeout(240_000);

test("capture the list and edit screens of Insights, Gallery, Media and Work", async ({ page }) => {
  mkdirSync(out, { recursive: true });
  await signIn(page);
  await page.goto("/admin/insights");
  await expect(page.getByRole("link", { name: "Fixture article" })).toBeVisible();
  await page.screenshot({ path: path.join(out, "insights-list.png"), fullPage: true });
  await page.goto("/admin/insights/1");
  await expect(page.getByLabel(/^Title/)).toHaveValue("Fixture article");
  await page.screenshot({ path: path.join(out, "insights-editor.png"), fullPage: true });

  await page.goto("/admin/gallery");
  await expect(page.getByRole("heading", { name: "Photos", exact: true })).toBeVisible();
  await page.locator('input[type="file"][multiple]').setInputFiles([
    { name: "review-1.png", mimeType: "image/png", buffer: PHOTO }, { name: "review-2.png", mimeType: "image/png", buffer: PHOTO }]);
  await expect(page.getByRole("article", { name: /Photo 2/ })).toBeVisible();
  await page.screenshot({ path: path.join(out, "gallery-review.png"), fullPage: true });

  await page.goto("/admin/media");
  await page.locator('input[type="file"][multiple]').setInputFiles([{ name: "media-review.png", mimeType: "image/png", buffer: PHOTO }]);
  await expect(page.getByRole("article", { name: /Photo 1/ })).toBeVisible();
  await page.screenshot({ path: path.join(out, "media-review.png"), fullPage: true });

  await page.goto("/admin/work");
  await expect(page.getByRole("heading", { name: "Work", exact: true })).toBeVisible();
  await page.screenshot({ path: path.join(out, "work-list.png"), fullPage: true });
  await page.goto("/admin/work/new");
  await expect(page.getByLabel(/^Title/)).toBeVisible();
  await page.screenshot({ path: path.join(out, "work-editor.png"), fullPage: true });
});
