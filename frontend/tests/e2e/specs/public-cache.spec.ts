import { expect, test, type APIRequestContext } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/**
 * Runs against `next build && next start` (the cache only exists in a production server).
 * The fixture backend's outage switch simulates a sleeping or broken Render backend.
 */
const fixtureBackend = "http://127.0.0.1:14201";

async function setOutage(request: APIRequestContext, mode: "off" | "503") {
  const response = await request.post(`${fixtureBackend}/__fixture/outage`, { data: { mode } });
  expect(response.ok()).toBe(true);
}

type Article = { id: number; revision: number; status: string; slug: string; title: string };
type Asset = { id: number; revision: number; visibility: "public" | "private" };

test.describe("public cache and failure behaviour", () => {
  test.afterEach(async ({ request }) => {
    await setOutage(request, "off");
  });

  test("a publish shows on the next public request, and an archive removes it", async ({ page }) => {
    await signIn(page);
    const suffix = Date.now().toString(36);
    const slug = `e2e-cache-${suffix}`;
    const title = `E2E cache ${suffix}`;

    const created = await studioFetch<Article>(page, "/api/studio/writing-articles", "POST", {
      title, slug, excerpt: "Isolated fixture excerpt.",
      body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Isolated fixture body." }] }] },
      plain_text: "Isolated fixture body.", category: 1, tags: [1],
    });
    expect(created.status).toBe(201);
    const article = created.data as Article;

    // Before publishing, this request caches "not found" for the slug. The publish must replace it.
    const before = await page.request.get(`/insights/${slug}`);
    expect(await before.text()).not.toContain(title);

    const published = await studioFetch<Article>(page, `/api/studio/writing/articles/${article.id}/publish`, "POST", {
      expected_revision: article.revision,
    });
    expect(published.status).toBe(200);
    await page.goto(`/insights/${slug}`);
    await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();

    const archived = await studioFetch<Article>(page, `/api/studio/writing-articles/${article.id}`, "DELETE", {
      expected_revision: (published.data as Article).revision,
    });
    expect(archived.status).toBe(200);
    const after = await page.request.get(`/insights/${slug}`);
    expect(await after.text()).not.toContain(title);
  });

  test("cached listings keep serving full content while the backend is down", async ({ page, request }) => {
    await signIn(page);
    await page.goto("/insights");
    await expect(page.getByRole("heading", { name: "Essays and notes" })).toBeVisible();
    await page.goto("/gallery");
    await expect(page.getByRole("heading", { name: "Gallery" })).toBeVisible();

    await setOutage(request, "503");
    const articles = await page.request.get("/insights");
    expect(articles.status()).toBe(200);
    expect(await articles.text()).toContain("Essays and notes");
    const gallery = await page.request.get("/gallery");
    expect(gallery.status()).toBe(200);
    expect(await gallery.text()).toContain("Fixture photograph");
  });

  test("a known detail page stays available while the backend is down, once it has been cached", async ({ page, request }) => {
    // Cached with `use cache: remote`: the copy exists only after a successful read, so warm it first.
    const warm = await page.request.get("/insights/fixture-article");
    expect(await warm.text()).toContain("Fixture article");
    await setOutage(request, "503");
    const response = await page.request.get("/insights/fixture-article");
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain("Fixture article");
  });

  test("an uncached page during an outage shows the visible outage copy, not a blank page", async ({ request }) => {
    // Fresh slug never requested before: nothing is cached, so the backend is needed and it is down.
    await setOutage(request, "503");
    const response = await request.get("/insights/fixture-article-never-cached");
    const body = await response.text();
    expect(response.status()).not.toBe(404);
    expect(body).toContain("This page is temporarily unavailable.");
  });

  test("an unknown slug with the backend up is not served as a page with content", async ({ page }) => {
    // Known limitation (see the phase 4 report): Next streams dynamic segments, so this answers 200 with
    // noindex rather than 404. The test pins the behaviour that matters for indexing: no content, noindex.
    const response = await page.request.get("/insights/no-such-article-e2e");
    const body = await response.text();
    expect(body).toContain('content="noindex"');
    expect(body).not.toContain("Fixture article");
  });

  test("a photo made private disappears from the cached gallery, and returns when public again", async ({ page, request }) => {
    await signIn(page);
    await page.goto("/gallery");
    await expect(page.getByText("Fixture photograph").first()).toBeVisible();

    // Read the asset's current revision from the fixture backend (the BFF has no GET for media).
    const detail = await request.get(`${fixtureBackend}/api/v1/admin/media/1`, {
      headers: { Authorization: "Bearer fixture-access" },
    });
    expect(detail.status()).toBe(200);
    const asset = (await detail.json()) as Asset;
    try {
      const hidden = await studioFetch<Asset>(page, "/api/media/1/visibility", "POST", {
        expected_revision: asset.revision, visibility: "private",
      });
      expect(hidden.status).toBe(200);
      const gallery = await page.request.get("/gallery");
      expect(await gallery.text()).not.toContain("Fixture photograph");
    } finally {
      const restored = await studioFetch<Asset>(page, "/api/media/1/visibility", "POST", {
        expected_revision: (asset.revision + 1), visibility: "public",
      });
      expect(restored.status).toBe(200);
    }
    const back = await page.request.get("/gallery");
    expect(await back.text()).toContain("Fixture photograph");
  });
});
