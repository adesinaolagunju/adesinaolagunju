import { expect, test } from "@playwright/test";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { signIn } from "../helpers/studio";

/** Phase 7c screenshots into report/70-current-state-audit/assets/phase-7c/. Runs with CAPTURE_7C=1. */
const out = path.resolve(__dirname, "..", "..", "..", "..", "report", "70-current-state-audit", "assets", "phase-7c");
const viewports = [{ name: "1440x900", width: 1440, height: 900 }, { name: "390x844", width: 390, height: 844 }];
const publicPages: [string, string][] = [
  ["home", "/"], ["about", "/about"], ["work", "/work"], ["case-study", "/work/fixture-project"], ["services", "/services"],
  ["insights", "/insights"], ["article", "/insights/fixture-article"], ["topic", "/topics/essays"], ["tag", "/tags/fixture"],
  ["gallery", "/gallery"], ["photo", "/gallery/fixture-photograph"], ["album", "/gallery/albums/fixture-album"],
  ["experience", "/experience"], ["initiatives", "/initiatives"], ["contact", "/contact"], ["privacy", "/privacy"],
  ["search", "/search?q=fixture"], ["not-found", "/work/capture-missing-project"],
];
const studioPages: [string, string][] = [
  ["studio-dashboard", "/admin/dashboard"], ["studio-profile", "/admin/profile"], ["studio-insights-editor", "/admin/insights/1"],
  ["studio-gallery-review", "/admin/gallery"], ["studio-work-editor", "/admin/work/new"], ["studio-inbox-panel", "/admin/inbox"],
];

test.skip(process.env.CAPTURE_7C !== "1", "screenshots are captured on request (CAPTURE_7C=1)");
test.setTimeout(900_000);

test("capture every public page at both sizes", async ({ page, request }) => {
  mkdirSync(out, { recursive: true });
  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const [name, route] of publicPages) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: path.join(out, `${name}-${viewport.name}.png`), fullPage: true });
    }
  }
  // Outage state (the fixture in 503 mode) on the home page's neighbour, to capture the calm state block.
  await request.post("http://127.0.0.1:14201/__fixture/outage", { data: { mode: "503" } });
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/insights/capture-outage-check");
    await page.screenshot({ path: path.join(out, "outage-1440x900.png"), fullPage: true });
  } finally {
    await request.post("http://127.0.0.1:14201/__fixture/outage", { data: { mode: "off" } });
  }
});

test("capture the lightbox, the article with its contents, and the open mobile menu", async ({ page }) => {
  mkdirSync(out, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/gallery");
  await page.getByRole("button", { name: /^Open / }).first().click();
  await expect(page.getByRole("dialog", { name: "Image lightbox" })).toBeVisible();
  await page.screenshot({ path: path.join(out, "lightbox-open-1440x900.png") });
  await page.keyboard.press("Escape");

  await page.goto("/insights/fixture-article");
  await expect(page.locator(".article-toc-desktop").getByRole("navigation", { name: "Table of contents" })).toBeVisible();
  await page.screenshot({ path: path.join(out, "article-with-contents-1440x900.png") });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Site menu" })).toBeVisible();
  await page.screenshot({ path: path.join(out, "mobile-menu-open-390x844.png") });
});

test("capture the Studio pages at 1440x900", async ({ page }) => {
  mkdirSync(out, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page);
  const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");
  for (const [name, route] of studioPages) {
    await page.goto(route);
    if (name === "studio-gallery-review") {
      await page.locator('input[type="file"][multiple]').setInputFiles([{ name: "review-capture.png", mimeType: "image/png", buffer: PHOTO }]);
      await expect(page.getByRole("article", { name: /Photo 1/ })).toBeVisible();
    }
    if (name === "studio-inbox-panel") {
      await page.getByRole("button", { name: /Project enquiry|Role question/ }).first().click();
      await expect(page.getByRole("link", { name: "Reply by email" })).toBeVisible();
    }
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: path.join(out, `${name}-1440x900.png`), fullPage: true });
  }
});
