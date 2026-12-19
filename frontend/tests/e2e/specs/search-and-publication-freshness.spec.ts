import { expect, test } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

type Article = { id: number; revision: number; status: string; slug: string; title: string };

/**
 * This is a publication-freshness check through the real BFF and fixture backend.
 * It does not assert shared tagged-cache invalidation; shared caching stays off.
 */
test("search reflects only currently published content after each write", async ({ page }) => {
  await signIn(page);
  const suffix = Date.now().toString(36);
  const phrase = `E2E freshness ${suffix}`;
  const slug = `e2e-freshness-${suffix}`;
  const created = await studioFetch<Article>(page, "/api/studio/writing-articles", "POST", {
    title: phrase, slug, excerpt: phrase,
    body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: phrase }] }] },
    plain_text: phrase, category: 1, tags: [1], private_note: "PRIVATE FIXTURE NOTE",
  });
  const article = created.data as Article;
  // The visible results. While a streamed page is revealed, React briefly keeps a hidden copy outside <main> (R3 note).
  const results = page.locator("#main-content");

  await page.goto(`/search?q=${encodeURIComponent(phrase)}`);
  await expect(results.getByText(`0 results for “${phrase}”.`)).toBeVisible();
  await expect(page.getByText("PRIVATE FIXTURE NOTE")).toHaveCount(0);

  const published = await studioFetch<Article>(page, `/api/studio/writing/articles/${article.id}/publish`, "POST", {
    expected_revision: article.revision,
  });
  expect(published.status).toBe(200);
  await page.goto(`/search?q=${encodeURIComponent(phrase)}`);
  await expect(page.getByRole("link", { name: phrase })).toBeVisible();

  const renamed = `${phrase} edited`;
  const edited = await studioFetch<Article>(page, `/api/studio/writing-articles/${article.id}`, "PATCH", {
    expected_revision: (published.data as Article).revision, title: renamed,
  });
  expect(edited.status).toBe(200);
  await page.goto(`/search?q=${encodeURIComponent(phrase)}`);
  await expect(page.getByRole("link", { name: renamed })).toBeVisible();

  const archived = await studioFetch<Article>(page, `/api/studio/writing-articles/${article.id}`, "DELETE", {
    expected_revision: (edited.data as Article).revision,
  });
  expect(archived.status).toBe(200);
  await page.goto(`/search?q=${encodeURIComponent(phrase)}`);
  await expect(results.getByText(`0 results for “${phrase}”.`)).toBeVisible();
});
