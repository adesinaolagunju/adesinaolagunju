import { expect, test } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { signIn } from "../helpers/studio";

/** Writes the phase 6b screenshots into report/70-current-state-audit/assets/phase-6b/. Runs with CAPTURE_6B=1. */
const out = path.resolve(__dirname, "..", "..", "..", "..", "report", "70-current-state-audit", "assets", "phase-6b");
const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");

test.skip(process.env.CAPTURE_6B !== "1", "screenshots are captured on request (CAPTURE_6B=1)");
test.setTimeout(600_000);

test("capture every phase 6b list and edit screen", async ({ page }) => {
  mkdirSync(out, { recursive: true });
  const shot = (name: string) => page.screenshot({ path: path.join(out, name), fullPage: true });
  await signIn(page);

  await page.goto("/admin/insights");
  await expect(page.getByRole("link", { name: "Fixture article", exact: true })).toBeVisible();
  await shot("insights-list.png");
  await page.goto("/admin/insights/1");
  await expect(page.getByLabel(/^Title/)).toHaveValue("Fixture article");
  await shot("insights-editor.png");

  await page.goto("/admin/gallery");
  await page.locator('input[type="file"][multiple]').setInputFiles([{ name: "review-1.png", mimeType: "image/png", buffer: PHOTO }]);
  await expect(page.getByRole("article", { name: /Photo 1/ })).toBeVisible();
  await shot("gallery-review.png");
  await page.getByRole("tab", { name: "Albums" }).click();
  await expect(page.getByRole("tab", { name: "Albums" })).toHaveAttribute("aria-selected", "true");
  await shot("gallery-albums.png");

  await page.goto("/admin/media");
  await page.locator('input[type="file"][multiple]').setInputFiles([{ name: "media-review.png", mimeType: "image/png", buffer: PHOTO }]);
  await expect(page.getByRole("article", { name: /Photo 1/ })).toBeVisible();
  await shot("media-review.png");

  await page.goto("/admin/work");
  await expect(page.getByRole("heading", { name: "Work", exact: true })).toBeVisible();
  await shot("work-list.png");
  await page.goto("/admin/work/new");
  await expect(page.getByLabel(/^Title/)).toBeVisible();
  await shot("work-editor.png");
  await page.goto("/admin/work/1");
  await expect(page.getByLabel(/^Title/)).toHaveValue(/Fixture project/);
  await shot("work-existing.png");

  await page.goto("/admin/experience");
  await expect(page.getByRole("tab", { name: "Jobs" })).toBeVisible();
  await shot("experience-jobs.png");
  await page.goto("/admin/experience?tab=skills");
  await expect(page.getByRole("heading", { name: "Skill groups" })).toBeVisible();
  await shot("experience-skills.png");
  await page.goto("/admin/experience?tab=credentials");
  await expect(page.getByRole("switch", { name: /^Verified/ })).toBeVisible();
  await shot("experience-credentials.png");

  await page.goto("/admin/initiatives");
  await expect(page.getByRole("tab", { name: "Initiatives" })).toBeVisible();
  await page.getByRole("button", { name: "Fixture initiative", exact: true }).click();
  await shot("initiatives-editor.png");

  await page.goto("/admin/services");
  await expect(page.getByRole("link", { name: "Fixture service", exact: true })).toBeVisible();
  await shot("services-list.png");
  await page.goto("/admin/services?service=1");
  await expect(page.getByLabel("Related case studies")).toBeVisible();
  await shot("services-editor.png");

  await page.goto("/admin/inbox");
  await page.getByRole("button", { name: /Project enquiry/ }).click();
  await expect(page.getByRole("link", { name: "Reply by email" })).toBeVisible();
  await shot("inbox-panel.png");

  await page.goto("/admin/profile");
  await page.locator("#contact").scrollIntoViewIfNeeded();
  await page.locator("#contact").screenshot({ path: path.join(out, "contact-display.png") });
  await page.goto("/admin/dashboard");
  await expect(page.getByRole("heading", { name: "Recently edited" })).toBeVisible();
  await shot("dashboard.png");
});
