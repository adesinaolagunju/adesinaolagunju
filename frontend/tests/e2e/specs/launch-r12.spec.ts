import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/** Phase R12 part 2: "not found" pages for visitors, and images in the theme's colours. */
const fixture = "http://127.0.0.1:14201";
const THEMES = JSON.parse(readFileSync(path.resolve(__dirname, "..", "theme-presets.json"), "utf8")) as {
  presets: { key: string; values: Record<string, unknown> }[]; tokens: Record<string, { light: Record<string, string> }>;
};

test.beforeEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });

test("every kind of missing page shows 'not found', is noindex and leaks nothing", async ({ request }) => {
  // With Cache Components the page shell (and its 200) is sent before the page knows the item is missing, so Next.js
  // marks these noindex instead of sending 404. The owner chose to keep that (report 97 §4). What must hold: the
  // visitor sees "not found", search engines don't index it, and nothing hidden is in the HTML.
  const missing = [
    "/insights/no-such-article-r12", "/work/no-such-project-r12", "/gallery/no-such-photo-r12",
    "/gallery/albums/no-such-album-r12", "/topics/no-such-topic-r12",
    // Switched off in the fixture (Features and Pages start off). /speaking is not here: when switched off it
    // redirects to /initiatives#speaking on purpose (phase R10).
    "/library", "/links", "/now", "/uses", "/press",
  ];
  for (const route of missing) {
    const response = await request.get(route);   // cookie-free: what a visitor or a crawler gets
    const html = await response.text();
    expect([200, 404], route).toContain(response.status());
    expect(html, route).toMatch(/<meta name="robots" content="noindex/);
    // Item pages say "This page could not be found."; the general not-found page says "Page not found.".
    expect(html, route).toMatch(/This page could not be found\.|Page not found\./);
    for (const hidden of ["Speaking topics", "Invite me to speak", "Currently reading", "Fixture project summary"]) {
      expect(html, `${route} must not contain "${hidden}"`).not.toContain(hidden);
    }
  }
  // An address that matches no route at all is a real 404.
  expect((await request.get("/no-such-page-r12")).status()).toBe(404);
});

async function publish(page: Page, key: string) {
  const preset = THEMES.presets.find((item) => item.key === key)!;
  const current = await studioFetch<{ revision: number }>(page, "/api/studio/theme?profile=1");
  const saved = await studioFetch(page, "/api/studio/theme", "POST", { profile: 1, expected_revision: current.data?.revision ?? 0, ...preset.values });
  expect(saved.status).toBe(200);
}

/** The colour of one pixel of a PNG served by the site, read in the browser. */
async function pixel(page: Page, src: string, x: number, y: number): Promise<string> {
  return page.evaluate(async ({ src, x, y }) => {
    const image = new Image();
    image.src = `${src}${src.includes("?") ? "&" : "?"}t=${Date.now()}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const [r, g, b] = context.getImageData(x, y, 1, 1).data;
    return `#${[r, g, b].map((value) => value.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
  }, { src, x, y });
}

test("share images, browser icons and the app manifest follow the published theme", async ({ page, request }) => {
  test.setTimeout(90_000);
  const original = THEMES.tokens.original.light.primary.toUpperCase();
  const ocean = THEMES.tokens.ocean.light.primary.toUpperCase();
  await page.goto("/about");
  expect(await pixel(page, "/opengraph-image", 4, 4)).toBe(original);
  await signIn(page);
  try {
    await publish(page, "ocean");
    await expect.poll(async () => (await (await request.get("/manifest.webmanifest")).json()).theme_color.toUpperCase(), { timeout: 20_000 }).toBe(ocean);
    for (const src of ["/opengraph-image", "/og/work/fixture-project", "/og/insights/fixture-article", "/icon", "/apple-icon"]) {
      await expect.poll(() => pixel(page, src, 2, 2), { message: src, timeout: 20_000 }).toBe(ocean);
    }
  } finally {
    await publish(page, "original");
  }
  await expect.poll(() => pixel(page, "/og/work/fixture-project", 2, 2), { timeout: 20_000 }).toBe(original);
});

test("no public page scrolls sideways on a narrow phone (320 px)", async ({ page }) => {
  // The launch rehearsal on real content found /about 219 px too wide at 390 px: its contents row (six sections)
  // widened the page instead of scrolling. 320 px is stricter than the real case, so the fixture's shorter rows count.
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 320, height: 720 });
  const wide: string[] = [];
  for (const route of ["/", "/about", "/experience", "/work", "/work/fixture-project", "/services", "/insights",
    "/insights/fixture-article", "/initiatives", "/gallery", "/contact", "/admin"]) {
    await page.goto(route);
    await expect(page.locator("#main-content, #studio-content").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) wide.push(`${route}: ${overflow}px`);
  }
  expect(wide).toEqual([]);
});
