import { expect, test } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/** Phase 5a: the new public URLs, redirects from the old ones, and draft isolation. Production build only. */

const redirects: [string, string][] = [
  ["/writing", "/insights"],
  ["/writing/fixture-article", "/insights/fixture-article"],
  ["/articles", "/insights"],
  ["/articles/fixture-article", "/insights/fixture-article"],
  ["/articles/category/essays", "/topics/essays"],
  ["/articles/tag/fixture", "/tags/fixture"],
  ["/portfolio", "/work"],
  ["/portfolio/fixture-project", "/work/fixture-project"],
];

test.describe("old URLs redirect permanently", () => {
  for (const [from, to] of redirects) {
    test(`${from} -> ${to}`, async ({ request }) => {
      const response = await request.get(from, { maxRedirects: 0 });
      expect([301, 308]).toContain(response.status());
      expect(response.headers()["location"]).toBe(to);
    });
  }
});

test.describe("insights, topics, tags, work and gallery", () => {
  test("the Insights list is complete in the HTML, without JavaScript", async ({ request }) => {
    const response = await request.get("/insights");
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain("Fixture article");
    expect(html).toContain("public article");
  });

  test("topic and tag filters and search narrow the Insights list in the browser", async ({ page }) => {
    await page.goto("/insights");
    await expect(page.getByRole("heading", { name: "Essays and notes" })).toBeVisible();
    // R7: tags sit under "More filters".
    await page.getByText("More filters").click();
    await page.getByRole("list", { name: "Tag" }).getByRole("button", { name: "Fixture", exact: true }).click();
    await expect(page.getByRole("link", { name: "Fixture article", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Systems" })).toHaveCount(0);
    await page.getByRole("button", { name: "All", exact: true }).first().click();
    await page.getByRole("searchbox").fill("no such words anywhere");
    await expect(page.getByText("No public articles match these filters.")).toBeVisible();
  });

  test("a topic page lists only its own published articles", async ({ request }) => {
    const response = await request.get("/topics/essays");
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain("Essays");
    expect(html).toContain("Fixture article");
    expect(await request.get("/topics/no-such-topic").then((r) => r.status())).toBe(200);
  });

  test("tag pages are noindex and follow", async ({ request }) => {
    const html = await (await request.get("/tags/fixture")).text();
    expect(html).toContain('content="noindex, follow"');
    expect(html).toContain("Fixture article");
  });

  test("an album page shows its title, description and published photos", async ({ request }) => {
    const response = await request.get("/gallery/albums/fixture-album");
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain("Fixture album");
    expect(html).toContain("Fixture album description.");
    expect(html).toContain("Fixture photograph");
  });

  test("the work list and a case study are served at the new URLs", async ({ request }) => {
    expect((await request.get("/work")).status()).toBe(200);
    const study = await (await request.get("/work/fixture-project")).text();
    expect(study).toContain("Fixture project");
    expect(study).toContain('href="/contact?type=web_project"');
  });
});

test.describe("drafts never leak into prerendered or generated public output", () => {
  test.afterEach(async ({ page }) => {
    await page.context().clearCookies();
  });

  test("a draft article is absent from the Insights list, its page, the sitemap, the feed and llms.txt", async ({ page, request }) => {
    await signIn(page);
    const suffix = Date.now().toString(36);
    const slug = `draft-leak-${suffix}`;
    const title = `Draft leak ${suffix}`;
    const created = await studioFetch<{ id: number; revision: number }>(page, "/api/studio/writing-articles", "POST", {
      title, slug, excerpt: "Draft excerpt.", body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Draft body." }] }] },
      plain_text: "Draft body.", category: 1, tags: [],
    });
    expect(created.status).toBe(201);
    expect(await (await request.get("/insights")).text()).not.toContain(title);
    expect(await (await request.get(`/insights/${slug}`)).text()).not.toContain(title);
    for (const path of ["/sitemaps/articles.xml", "/feed.xml", "/feed.json", "/llms-full.txt"]) {
      expect(await (await request.get(path)).text(), path).not.toContain(slug);
    }
    const draft = created.data as { id: number; revision: number };
    await studioFetch(page, `/api/studio/writing-articles/${draft.id}`, "DELETE", { expected_revision: draft.revision });
  });
});

test("publishing a new article shows it on /insights and its page on the next request", async ({ page, request }) => {
  await signIn(page);
  const suffix = Date.now().toString(36);
  const slug = `new-insight-${suffix}`;
  const title = `New insight ${suffix}`;
  const created = await studioFetch<{ id: number; revision: number }>(page, "/api/studio/writing-articles", "POST", {
    title, slug, excerpt: "Fresh.", body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Fresh body." }] }] },
    plain_text: "Fresh body.", category: 1, tags: [],
  });
  const item = created.data as { id: number; revision: number };
  const published = await studioFetch(page, `/api/studio/writing/articles/${item.id}/publish`, "POST", { expected_revision: item.revision });
  expect(published.status).toBe(200);
  expect(await (await request.get("/insights")).text()).toContain(title);
  expect(await (await request.get(`/insights/${slug}`)).text()).toContain(title);
});

test.describe("gallery lightbox (R0, shared Lightbox since R3)", () => {
  test("is not in the page until a photo is opened, and goes away again on close", async ({ page }) => {
    await page.goto("/gallery");
    const lightbox = page.getByRole("dialog", { name: "Image lightbox" });
    await expect(lightbox).toHaveCount(0);
    const opener = page.getByRole("button", { name: "Open Fixture photograph" });
    await opener.click();
    await expect(lightbox).toBeVisible();
    await expect(lightbox.getByRole("button", { name: "Close" })).toBeFocused();
    await expect(lightbox.getByRole("img", { name: /./ }).first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(lightbox).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
});
