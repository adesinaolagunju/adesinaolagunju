import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../helpers/studio";

/**
 * Phase 7c: every violation (all impacts) on every public route and on the Studio pages, at 1440x900 and 390x844,
 * written to report/70-current-state-audit/assets/phase-7c/axe-all.json. Runs with AXE_REPORT=1.
 * The fail condition is the same as the accessibility spec: serious or critical violations must be zero.
 */
const out = path.resolve(__dirname, "..", "..", "..", "..", "report", "70-current-state-audit", "assets", "phase-7c");
const viewports = [{ width: 1440, height: 900 }, { width: 390, height: 844 }];
const publicRoutes = [
  "/", "/about", "/work", "/work/fixture-project", "/services", "/insights", "/insights/fixture-article",
  "/topics/essays", "/tags/fixture", "/gallery", "/gallery/fixture-photograph", "/gallery/albums/fixture-album",
  "/experience", "/initiatives", "/contact", "/privacy", "/search?q=test", "/work/axe-missing-project",
];
const studioRoutes = ["/admin/dashboard", "/admin/profile", "/admin/insights/1", "/admin/gallery", "/admin/work/new", "/admin/inbox"];

type Finding = { impact: string; id: string; help: string; nodes: number };
const findings: Record<string, { viewport: string; findings: Finding[] }[]> = {};

async function scan(page: Page, route: string, viewport: string) {
  // Scan the loaded page: Studio editors render their headings after the first data request.
  await page.waitForLoadState("networkidle");
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  (findings[route] ??= []).push({
    viewport,
    findings: results.violations.map((violation) => ({ impact: violation.impact ?? "unknown", id: violation.id, help: violation.help, nodes: violation.nodes.length })),
  });
  return results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical");
}

test.describe("axe reporting", () => {
  test.skip(process.env.AXE_REPORT !== "1", "axe listing runs on request (AXE_REPORT=1)");
  test.setTimeout(900_000);

  test.afterAll(() => {
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, "axe-all.json"), JSON.stringify(findings, null, 2) + "\n");
  });

  for (const viewport of viewports) {
    const label = `${viewport.width}x${viewport.height}`;
    test(`public routes at ${label}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const failing: string[] = [];
      for (const route of publicRoutes) {
        await page.goto(route);
        const blocking = await scan(page, route, label);
        if (blocking.length) failing.push(`${route}: ${blocking.map((item) => item.id).join(", ")}`);
      }
      expect(failing).toEqual([]);
    });
  }

  test("studio pages at 1440x900 have no serious or critical violations", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page);
    const failing: string[] = [];
    for (const route of studioRoutes) {
      await page.goto(route);
      const blocking = await scan(page, route, "1440x900");
      if (blocking.length) failing.push(`${route}: ${blocking.map((item) => item.id).join(", ")}`);
    }
    expect(failing).toEqual([]);
  });
});
