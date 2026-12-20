import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/**
 * Phase R12: visual comparison screenshots. Each key page, at desktop and phone size, is compared with a saved
 * baseline (`visual-r12.spec.ts-snapshots/`). A change of more than 1 % of the pixels fails and Playwright writes the
 * expected, actual and difference images to `test-results/`.
 *
 * Runs on request only (`VISUAL=1`): fonts are drawn slightly differently on other machines, so the baselines belong
 * to the machine that made them. After an intended design change, update them with
 * `VISUAL=1 CI=1 npx playwright test visual-r12 --update-snapshots` and look at the new images before committing.
 */
const PAGES = [
  ["home", "/"], ["case-study", "/work/fixture-project"], ["article", "/insights/fixture-article"],
  ["experience", "/experience"], ["contact", "/contact"], ["gallery", "/gallery"],
] as const;
const SIZES = [["desktop", 1280, 900], ["phone", 390, 844]] as const;
const fixture = "http://127.0.0.1:14201";

test.describe("visual comparison", () => {
  test.skip(process.env.VISUAL !== "1", "visual comparison runs on request (VISUAL=1)");
  test.beforeEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });

  for (const [size, width, height] of SIZES) {
    for (const [name, route] of PAGES) {
      test(`${name} at ${size} size looks as before`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.goto(route);
        await expect(page.locator("#main-content")).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await expect(page).toHaveScreenshot(`${name}-${size}.png`, {
          animations: "disabled", caret: "hide", maxDiffPixelRatio: 0.01,
          // The owner's local time changes every minute.
          mask: [page.locator(".public-local-time time")],
        });
      });
    }

    test(`Studio dashboard at ${size} size looks as before`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await signIn(page);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await page.waitForLoadState("networkidle");
      await expect(page).toHaveScreenshot(`studio-dashboard-${size}.png`, {
        animations: "disabled", caret: "hide", maxDiffPixelRatio: 0.01,
        // Relative times ("3 minutes ago") and today's date move on their own.
        mask: [page.locator("time"), page.locator(".studio-save-state")],
      });
    });
  }
});
