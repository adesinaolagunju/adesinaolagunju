import { expect, test } from "@playwright/test";

/** Phase 8a: every public route type has its own head (title, description, canonical), sitemaps and feeds are right. */
const ROUTES = [
  "/", "/about", "/work", "/work/fixture-project", "/services", "/insights", "/insights/fixture-article",
  "/topics/essays", "/tags/fixture", "/gallery", "/gallery/fixture-photograph", "/gallery/albums/fixture-album",
  "/experience", "/initiatives", "/contact", "/privacy", "/search?q=test",
];

const entities = (value: string) => value.replace(/&quot;/g, '"').replace(/&#x27;|&#39;|&apos;/g, "'")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function head(html: string) {
  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1] ?? "";
  const description = entities(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? "");
  const canonicals = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((match) => match[1]);
  return { title, description, canonicals };
}

test("every public route type has a unique title, a 70-160 character description and one absolute canonical", async ({ request }) => {
  const titles = new Map<string, string>();
  for (const route of ROUTES) {
    const response = await request.get(route);
    expect(response.status(), route).toBe(200);
    const { title, description, canonicals } = head(await response.text());
    expect(title, route).not.toBe("");
    expect(titles.has(title), `${route} repeats the title of ${titles.get(title)}`).toBe(false);
    titles.set(title, route);
    expect(description.length, `${route}: "${description}"`).toBeGreaterThanOrEqual(70);
    expect(description.length, `${route}: "${description}"`).toBeLessThanOrEqual(160);
    expect(canonicals.length, route).toBe(1);
    expect(canonicals[0], route).toMatch(/^https?:\/\/[^/]+/);
  }
});

test("query variants canonicalise to the bare path", async ({ request }) => {
  for (const [variant, bare] of [["/work/fixture-project?utm=1", "/work/fixture-project"], ["/insights?page=2", "/insights"]]) {
    const { canonicals } = head(await (await request.get(variant)).text());
    expect(canonicals, variant).toHaveLength(1);
    expect(new URL(canonicals[0]).pathname, variant).toBe(bare);
    expect(new URL(canonicals[0]).search, variant).toBe("");
  }
});

test("detail pages show a visible breadcrumb with the current page marked", async ({ request }) => {
  for (const route of ["/work/fixture-project", "/insights/fixture-article", "/topics/essays", "/tags/fixture",
    "/gallery/fixture-photograph", "/gallery/albums/fixture-album"]) {
    const html = await (await request.get(route)).text();
    expect(html, route).toContain('aria-label="Breadcrumb"');
    expect(html, route).toMatch(/<span aria-current="page">[^<]+<\/span>/);
  }
});

test("article and profile pages declare their Open Graph type and social image", async ({ request }) => {
  const article = await (await request.get("/insights/fixture-article")).text();
  expect(article).toContain('property="og:type" content="article"');
  expect(article).toMatch(/property="article:published_time"/);
  expect(article).toMatch(/property="og:image" content="https?:\/\/[^"]+"/);
  const about = await (await request.get("/about")).text();
  expect(about).toContain('property="og:type" content="profile"');
});

test("tag pages stay out of the index but still follow", async ({ request }) => {
  const html = await (await request.get("/tags/fixture")).text();
  expect(html).toMatch(/<meta name="robots" content="noindex, follow"/);
});

test("the page sitemap lists exactly the indexable pages, with lastmod on every entry", async ({ request }) => {
  const response = await request.get("/sitemaps/pages.xml");
  expect(response.status()).toBe(200);
  const xml = await response.text();
  const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  for (const path of ["/", "/about", "/work", "/insights", "/gallery"]) expect(locs, path).toContain(path);
  for (const excluded of ["/search", "/tags/fixture", "/admin"]) expect(locs.some((loc) => loc.startsWith(excluded)), excluded).toBe(false);
  expect((xml.match(/<url>/g) ?? []).length).toBe((xml.match(/<lastmod>/g) ?? []).length);
});

test("the article and case study sitemaps carry lastmod on every entry and no tag or search pages", async ({ request }) => {
  for (const name of ["articles", "projects", "gallery"]) {
    const xml = await (await request.get(`/sitemaps/${name}.xml`)).text();
    expect((xml.match(/<url>/g) ?? []).length, name).toBe((xml.match(/<lastmod>/g) ?? []).length);
    expect(xml, name).not.toContain("/tags/");
    expect(xml, name).not.toContain("/search");
  }
});

test("unknown sitemap names are not found", async ({ request }) => {
  expect((await request.get("/sitemaps/private.xml")).status()).toBe(404);
});

test("the feeds link articles on the site, with authors, dates and short excerpts", async ({ request }) => {
  const rss = await (await request.get("/feed.xml")).text();
  expect(rss).toMatch(/<link>https?:\/\/[^<]*\/insights\/fixture-article<\/link>/);
  expect(rss).toContain("<dc:creator>");
  expect(rss).toContain("<pubDate>");
  expect(rss).toContain('rel="self"');
  const json = await (await request.get("/feed.json")).json();
  const item = json.items.find((entry: { url: string }) => entry.url.endsWith("/insights/fixture-article"));
  expect(item).toBeTruthy();
  expect(item.date_published).toBeTruthy();
  expect(item.summary.length).toBeLessThanOrEqual(300);
});

test("/favicon.ico returns the generated icon", async ({ request }) => {
  const response = await request.get("/favicon.ico");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("image/png");
});

test("every social image a page names is served (fetched, image/png)", async ({ request }) => {
  for (const route of ["/", "/about", "/work/fixture-project", "/insights/fixture-article", "/topics/essays", "/gallery/albums/fixture-album"]) {
    const html = await (await request.get(route)).text();
    const image = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1];
    expect(image, route).toBeTruthy();
    const response = await request.get(new URL(image as string).pathname);
    expect(response.status(), `${route} -> ${image}`).toBe(200);
    expect(response.headers()["content-type"], image).toContain("image/png");
  }
});
