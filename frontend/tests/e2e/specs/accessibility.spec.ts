import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

/** Phase 7a: axe on the key public screens at desktop and mobile sizes. Serious and critical violations fail. */
const fixtureBackend = "http://127.0.0.1:14201";
const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
];

async function setOutage(request: APIRequestContext, mode: "off" | "503") {
  const response = await request.post(`${fixtureBackend}/__fixture/outage`, { data: { mode } });
  expect(response.ok()).toBe(true);
}

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.impact}: ${violation.id} (${violation.nodes.length} nodes) ${violation.help}`);
}

for (const viewport of viewports) {
  test.describe(`axe at ${viewport.name} ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    for (const path of [
      "/", "/about", "/work", "/work/fixture-project", "/services", "/insights", "/insights/fixture-article",
      "/topics/essays", "/tags/fixture", "/gallery", "/gallery/fixture-photograph", "/gallery/albums/fixture-album",
      "/experience", "/initiatives", "/contact", "/privacy", "/search?q=test",
    ]) {
      test(`${path} has no serious or critical violations`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator("#main-content")).toBeVisible();
        expect(await serious(page)).toEqual([]);
      });
    }

    test("the not-found state has no serious or critical violations", async ({ page }) => {
      await page.goto("/work/axe-missing-project");
      await expect(page.getByRole("heading", { name: "This page could not be found." })).toBeVisible();
      expect(await serious(page)).toEqual([]);
    });

    test("the outage state has no serious or critical violations", async ({ page, request }) => {
      await setOutage(request, "503");
      try {
        await page.goto("/insights/axe-outage-check");
        // The outage copy, or a not-found state if the page cannot be read at all. Either is a calm, named state.
        await expect(page.locator("h1").first()).toBeVisible();
        expect(await serious(page)).toEqual([]);
      } finally {
        await setOutage(request, "off");
      }
    });
  });
}
