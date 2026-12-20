import AxeBuilder from "@axe-core/playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/**
 * Phase R12: axe on the public site for every theme preset, in light and in dark mode.
 *
 * The presets and their tokens come from `tests/e2e/theme-presets.json`, generated from the real backend's theme engine
 * (a backend test keeps it in sync). Each preset is published through the Studio API, exactly as the Appearance screen
 * does, so the public cache is refreshed the same way. The optional sections are switched on so their pages and blocks
 * are scanned too.
 *
 * Every run scans a sample of key pages. `QUALITY_MATRIX=full` scans every public page; `QUALITY_REPORT=<dir>` also
 * writes every finding (all impacts) to `<dir>/axe-matrix.json`. Serious and critical findings fail.
 */
type Tokens = Record<string, string>;
const THEMES = JSON.parse(readFileSync(path.resolve(__dirname, "..", "theme-presets.json"), "utf8")) as {
  presets: { key: string; name: string; values: Record<string, unknown> }[];
  tokens: Record<string, { light: Tokens; dark: Tokens }>;
};
const SAMPLE = ["/", "/work/fixture-project", "/insights/fixture-article", "/experience", "/contact", "/services"];
const FULL = [
  "/", "/about", "/work", "/work/fixture-project", "/services", "/insights", "/insights/fixture-article", "/topics/essays",
  "/tags/fixture", "/gallery", "/gallery/fixture-photograph", "/gallery/albums/fixture-album", "/experience", "/initiatives",
  "/contact", "/privacy", "/search?q=test", "/links", "/speaking", "/library", "/work/axe-missing-project",
];
const ROUTES = process.env.QUALITY_MATRIX === "full" ? FULL : SAMPLE;
const FEATURES = { testimonials: true, service_pricing: true, links_page: true, faq: true, awards: true, languages: true, speaking_page: true, library: true };
const OFF = Object.fromEntries(Object.keys(FEATURES).map((key) => [key, false]));
const fixture = "http://127.0.0.1:14201";

type Finding = { impact: string; id: string; help: string; nodes: string[] };
const report: { preset: string; mode: string; route: string; findings: Finding[] }[] = [];

async function publishTheme(page: Page, key: string) {
  const preset = THEMES.presets.find((item) => item.key === key)!;
  const current = await studioFetch<{ revision: number }>(page, "/api/studio/theme?profile=1");
  const saved = await studioFetch(page, "/api/studio/theme", "POST", { profile: 1, expected_revision: current.data?.revision ?? 0, ...preset.values });
  expect(saved.status, `publish ${key}`).toBe(200);
}

async function setFeatures(page: Page, values: Record<string, boolean>) {
  const current = await studioFetch<{ revision: number }>(page, "/api/studio/site-features?profile=1");
  const saved = await studioFetch(page, "/api/studio/site-features", "POST", { profile: 1, expected_revision: current.data?.revision ?? 0, values });
  expect(saved.status).toBe(200);
}

async function owner(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page);
  return { page, close: () => context.close() };
}

async function scan(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.map((item) => ({ impact: item.impact ?? "unknown", id: item.id, help: item.help, nodes: item.nodes.slice(0, 5).map((node) => node.target.join(" ")) }));
}

test.describe("every theme preset in light and dark", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser, request }) => {
    await request.post(`${fixture}/__fixture/reset`);
    const studio = await owner(browser);
    await setFeatures(studio.page, FEATURES);
    await studio.close();
  });

  test.afterAll(async ({ browser, request }) => {
    // Restore the launch look through the Studio (which refreshes the public cache), then the fixture data.
    const studio = await owner(browser);
    await publishTheme(studio.page, "original");
    await setFeatures(studio.page, OFF);
    await studio.close();
    await request.post(`${fixture}/__fixture/reset`);
    const dir = process.env.QUALITY_REPORT;
    if (dir) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, "axe-matrix.json"), `${JSON.stringify({ routes: ROUTES, results: report }, null, 1)}\n`);
    }
  });

  for (const preset of THEMES.presets) {
    test(`${preset.name}: no serious or critical findings in light or dark`, async ({ browser }) => {
      test.setTimeout(60_000 + ROUTES.length * 2 * 8_000);
      const studio = await owner(browser);
      await publishTheme(studio.page, preset.key);
      await studio.close();
      const failures: string[] = [];
      for (const mode of ["light", "dark"] as const) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        if (mode === "dark") await context.addInitScript(() => { try { localStorage.setItem("site-colour-mode", "dark"); } catch { /* storage off */ } });
        const page = await context.newPage();
        for (const route of ROUTES) {
          await page.goto(route);
          await expect(page.locator("#main-content")).toBeVisible();
          if (mode === "dark") await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
          // The page really uses this preset (fresh from the cache), not the previous one.
          await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector(".site-theme")!).getPropertyValue("--color-primary").trim().toUpperCase()),
            { message: `${preset.key} ${mode} ${route}` }).toBe(THEMES.tokens[preset.key][mode].primary.toUpperCase());
          const findings = await scan(page);
          report.push({ preset: preset.key, mode, route, findings });
          for (const item of findings.filter((finding) => finding.impact === "serious" || finding.impact === "critical")) {
            failures.push(`${mode} ${route}: ${item.impact} ${item.id} (${item.nodes.join(", ")})`);
          }
        }
        await context.close();
      }
      expect(failures).toEqual([]);
    });
  }
});
