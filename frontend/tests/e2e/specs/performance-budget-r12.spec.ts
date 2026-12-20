import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../helpers/studio";

/**
 * Phase R12: the performance budget. A first visit (empty cache) to each key page may download at most this many
 * compressed kilobytes of JavaScript, CSS, fonts and images, and at most this many requests.
 *
 * Byte counts are stable from run to run, unlike Lighthouse scores, so they can fail a build. They are the response
 * bodies as sent over the network (compressed), counted by Playwright.
 * Images come from the local test image host, so their sizes are the fixture's, not your photos'.
 *
 * `QUALITY_REPORT=<dir>` writes the measurements to `<dir>/performance-budget.json`.
 */
type Budget = { js: number; css: number; font: number; image: number; requests: number };
type Sizes = Budget;

// Kilobytes (1 KB = 1024 bytes). Set in R12 from the measured sizes plus about 15 % headroom (report 96): public pages
// measured 256–262 KB JS, 36 KB CSS, 105 KB fonts, up to 43 KB of fixture images and 47–53 requests.
const PUBLIC_BUDGET: Budget = { js: 300, css: 42, font: 120, image: 100, requests: 62 };
const BUDGETS: Record<string, Budget> = {
  "/": PUBLIC_BUDGET,
  "/work/fixture-project": PUBLIC_BUDGET,
  "/insights/fixture-article": PUBLIC_BUDGET,
  "/experience": PUBLIC_BUDGET,
  "/contact": PUBLIC_BUDGET,
  "/gallery": PUBLIC_BUDGET,
};
// The dashboard measured 407 KB JS, 36 KB CSS, 105 KB fonts and 88 requests.
const STUDIO_BUDGET: Budget = { js: 470, css: 42, font: 120, image: 50, requests: 102 };
const MEASURE = process.env.BUDGET_MEASURE === "1";
const measured: Record<string, Sizes> = {};

/**
 * Counts every response the page receives through Playwright, so cross-origin images count too (the browser's own
 * Resource Timing hides their sizes). `responseBodySize` is the body as sent over the network, so compression counts.
 */
function track(page: Page) {
  const responses: { url: string; type: string; size: Promise<number> }[] = [];
  page.on("requestfinished", (request) => {
    responses.push({ url: request.url(), type: request.resourceType(), size: request.sizes().then((sizes) => sizes.responseBodySize).catch(() => 0) });
  });
  return async (): Promise<Sizes> => {
    await page.waitForLoadState("networkidle");
    const totals = { js: 0, css: 0, font: 0, image: 0, requests: responses.length };
    for (const response of responses) {
      const bytes = await response.size;
      if (response.type === "script") totals.js += bytes;
      else if (response.type === "stylesheet") totals.css += bytes;
      else if (response.type === "font") totals.font += bytes;
      else if (response.type === "image") totals.image += bytes;
    }
    const kb = (value: number) => Math.round(value / 102.4) / 10;
    return { js: kb(totals.js), css: kb(totals.css), font: kb(totals.font), image: kb(totals.image), requests: totals.requests };
  };
}

function overBudget(route: string, actual: Sizes, budget: Budget) {
  return (Object.keys(budget) as (keyof Budget)[]).filter((key) => actual[key] > budget[key])
    .map((key) => `${route} ${key}: ${actual[key]}${key === "requests" ? "" : " KB"} > ${budget[key]}`);
}

test.describe("performance budget", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ viewport: { width: 390, height: 844 } });

  test.afterAll(() => {
    if (MEASURE) console.log(JSON.stringify(measured, null, 1));
    const dir = process.env.QUALITY_REPORT;
    if (dir) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, "performance-budget.json"), `${JSON.stringify({ budgets: { ...BUDGETS, "/admin/dashboard": STUDIO_BUDGET }, measured }, null, 1)}\n`);
    }
  });

  for (const [route, budget] of Object.entries(BUDGETS)) {
    test(`${route} stays within its budget on a first visit`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      const sizes = track(page);
      await page.goto(route);
      await expect(page.locator("#main-content")).toBeVisible();
      // Scroll once so lazy images below the fold count too.
      await page.mouse.wheel(0, 4000);
      measured[route] = await sizes();
      await context.close();
      if (!MEASURE) expect(overBudget(route, measured[route], budget)).toEqual([]);
    });
  }

  test("the Studio dashboard stays within its budget", async ({ browser }) => {
    const login = await browser.newContext();
    await signIn(await login.newPage());
    // A fresh browser cache with the signed-in cookies: a true first load of the dashboard.
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, storageState: await login.storageState() });
    await login.close();
    const page = await context.newPage();
    const sizes = track(page);
    await page.goto("/admin/dashboard");
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    measured["/admin/dashboard"] = await sizes();
    await context.close();
    if (!MEASURE) expect(overBudget("/admin/dashboard", measured["/admin/dashboard"], STUDIO_BUDGET)).toEqual([]);
  });
});
