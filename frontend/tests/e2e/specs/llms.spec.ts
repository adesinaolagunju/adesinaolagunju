import { expect, test } from "@playwright/test";

/** Phase 8b: llms.txt and llms-full.txt have the llmstxt.org shape, use only published content, and stay under the cap. */
test("llms.txt has the owner's name, one summary line and the H2 sections in order", async ({ request }) => {
  const response = await request.get("/llms.txt");
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("text/plain");
  const text = await response.text();
  expect(text.split("\n")[0]).toBe("# Fixture author");
  expect(text).toMatch(/^> .+$/m);
  const sections = [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1]);
  expect(sections).toEqual(["About", "Work", "Services", "Insights", "Optional"]);
  expect(text).toMatch(/- \[About\]\(http:\/\/127\.0\.0\.1:14200\/about\)/);
  expect(text).toMatch(/- \[RSS feed\]\(http:\/\/127\.0\.0\.1:14200\/feed\.xml\)/);
});

test("llms-full.txt carries the content with URL lines, no drafts, scheduled or private items, and no oversize", async ({ request }) => {
  const response = await request.get("/llms-full.txt");
  expect(response.status()).toBe(200);
  const text = await response.text();
  expect(Buffer.byteLength(text)).toBeLessThanOrEqual(1_500_000);
  expect(text).toMatch(/^## About$/m);
  expect(text).toMatch(/^URL: http:\/\/127\.0\.0\.1:14200\/about$/m);
  expect(text).not.toContain("Scheduled fixture article");
  expect(text).not.toContain("Private image fixture article");
  expect(text).not.toMatch(/\bdraft\b/i);
});

test("/indexnow-key.txt is 404 when no key is configured (the fixture has none)", async ({ request }) => {
  expect((await request.get("/indexnow-key.txt")).status()).toBe(404);
});
