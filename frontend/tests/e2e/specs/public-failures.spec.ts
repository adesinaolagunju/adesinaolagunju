import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/** Runs against `next build && next start`. The fixture backend is the only backend. */
const fixtureBackend = "http://127.0.0.1:14201";
const RESPONSE_BUDGET_MS = 15_000;

async function setFixture(request: APIRequestContext, path: "/__fixture/outage" | "/__fixture/empty", data: object) {
  const response = await request.post(`${fixtureBackend}${path}`, { data });
  expect(response.ok()).toBe(true);
}

/** Any write expires the affected public tags. Toggling a photo's visibility expires every public tag. */
async function touchPublicCache(page: Page, request: APIRequestContext) {
  const detail = await request.get(`${fixtureBackend}/api/v1/admin/media/1`, { headers: { Authorization: "Bearer fixture-access" } });
  const asset = (await detail.json()) as { revision: number; visibility: string };
  const hidden = await studioFetch(page, "/api/media/1/visibility", "POST", { expected_revision: asset.revision, visibility: "private" });
  expect(hidden.status).toBe(200);
  const shown = await studioFetch(page, "/api/media/1/visibility", "POST", { expected_revision: asset.revision + 1, visibility: "public" });
  expect(shown.status).toBe(200);
}

test.describe("public responses during an outage", () => {
  test.afterEach(async ({ request }) => {
    await setFixture(request, "/__fixture/outage", { mode: "off" });
  });

  test("each public page finishes responding within 15 s while the backend returns 503", async ({ request }) => {
    await setFixture(request, "/__fixture/outage", { mode: "503" });
    const pages: [string, string][] = [
      ["/", "Fixture author"],
      ["/about", "Fixture author"],
      ["/articles/fixture-article", "Fixture article"],
      ["/gallery/fixture-photograph", "Fixture photograph"],
      ["/portfolio/fixture-project", "Fixture project"],
    ];
    for (const [path, marker] of pages) {
      const started = Date.now();
      const response = await request.get(path, { timeout: RESPONSE_BUDGET_MS });
      const elapsed = Date.now() - started;
      expect(elapsed, `${path} took ${elapsed} ms`).toBeLessThan(RESPONSE_BUDGET_MS);
      const body = await response.text();
      // Either the cached or prerendered content, or the visible outage copy. Never a blank page.
      expect(body.includes(marker) || body.includes("This page is temporarily unavailable."), path).toBe(true);
    }
  });
});

test.describe("unknown items and empty states", () => {
  test.afterEach(async ({ request }) => {
    await setFixture(request, "/__fixture/empty", { enabled: false });
  });

  test("an unknown article, photo or case study shows visible copy with links to Home and the parent section", async ({ page }) => {
    const cases: [string, string][] = [
      ["/articles/no-such-article-e2e", "/articles"],
      ["/gallery/no-such-photo-e2e", "/gallery"],
      ["/portfolio/no-such-project-e2e", "/portfolio"],
    ];
    for (const [path, parent] of cases) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "This page could not be found." })).toBeVisible();
      await expect(page.getByRole("main").getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
      await expect(page.locator(`main a[href="${parent}"]`)).toBeVisible();
      const response = await page.request.get(path);
      expect(response.status()).toBe(200);
      expect(await response.text()).toContain('content="noindex"');
    }
  });

  test("with nothing published, /articles and /gallery show the empty state with HTTP 200", async ({ page, request }) => {
    await signIn(page);
    await setFixture(request, "/__fixture/empty", { enabled: true });
    await touchPublicCache(page, request);

    const articles = await page.request.get("/articles");
    expect(articles.status()).toBe(200);
    expect(await articles.text()).toContain("No public articles match these filters.");

    const gallery = await page.request.get("/gallery");
    expect(gallery.status()).toBe(200);
    expect(await gallery.text()).toContain("No published images match these filters.");

    await setFixture(request, "/__fixture/empty", { enabled: false });
    await touchPublicCache(page, request);
    const restored = await page.request.get("/gallery");
    expect(await restored.text()).toContain("Fixture photograph");
  });
});
