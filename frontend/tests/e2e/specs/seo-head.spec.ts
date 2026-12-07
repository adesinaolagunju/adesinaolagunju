import { expect, test } from "@playwright/test";

/** Phase 8a: head metadata, robots, the manifest, icons and the social image, against the production build. */
const fixtureBackend = "http://127.0.0.1:14201";

test("the home page head has a title template, a description, a canonical, feeds and a social image", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toMatch(/<title>[^<]+<\/title>/);
  expect(html).toMatch(/<meta name="description" content="[^"]{20,160}"/);
  expect(html).toMatch(/<link rel="canonical" href="https?:\/\/[^"]+\/"/);
  expect(html).toContain('type="application/rss+xml"');
  expect(html).toContain('type="application/feed+json"');
  expect(html).toContain('property="og:image"');
  expect(html).toContain('name="twitter:card" content="summary_large_image"');
});

test("an about page has its own canonical and the feed links", async ({ request }) => {
  const html = await (await request.get("/about")).text();
  expect(html).toMatch(/<link rel="canonical" href="https?:\/\/[^"]+\/about"/);
  expect(html).toContain('type="application/rss+xml"');
});

test("robots.txt names every crawler and the sitemap, and keeps the private paths out", async ({ request }) => {
  const text = await (await request.get("/robots.txt")).text();
  for (const bot of ["Googlebot", "GPTBot", "ClaudeBot", "PerplexityBot", "Applebot-Extended", "DeepSeekBot"]) {
    expect(text).toContain(`User-agent: ${bot}`);
  }
  expect(text).toContain("Disallow: /admin");
  expect(text).toContain("Disallow: /api/");
  expect(text).toContain("Sitemap: ");
});

test("the manifest, icons and the default social image return images and JSON", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.status()).toBe(200);
  const body = await manifest.json();
  expect(body.theme_color).toBe("#14213D");
  for (const path of ["/icon", "/apple-icon", "/opengraph-image"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["content-type"], path).toContain("image/png");
  }
});

test("API responses are marked noindex, nofollow", async ({ request }) => {
  const response = await request.get(`${fixtureBackend}/api/v1/public/homepage`);
  expect(response.headers()["x-robots-tag"]).toBe("noindex, nofollow");
});
