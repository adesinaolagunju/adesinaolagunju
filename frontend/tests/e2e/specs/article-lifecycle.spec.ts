import { expect, test } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

type Article = { id: number; revision: number; status: string; slug: string; title: string };

/** The public route intentionally renders its shell for unknown slugs, so freshness is asserted on content, not status. */
test("article create, publish, edit, and archive are reflected on public pages", async ({ page }) => {
  await signIn(page);
  const suffix = Date.now().toString(36);
  const slug = `e2e-article-${suffix}`;
  const title = `E2E article ${suffix}`;
  const created = await studioFetch<Article>(page, "/api/studio/writing-articles", "POST", {
    title, slug, excerpt: "Isolated fixture excerpt.",
    body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Isolated fixture body." }] }] },
    plain_text: "Isolated fixture body.", category: 1, tags: [1], private_note: "PRIVATE FIXTURE NOTE",
  });
  expect(created.status).toBe(201);
  const article = created.data as Article;

  const draftPage = await page.request.get(`/articles/${slug}`);
  expect(draftPage.status()).toBe(200);
  expect(await draftPage.text()).not.toContain(title);

  const published = await studioFetch<Article>(page, `/api/studio/writing/articles/${article.id}/publish`, "POST", {
    expected_revision: article.revision,
  });
  expect(published.status).toBe(200);
  await page.goto(`/articles/${slug}`);
  await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();
  await expect(page.getByText("PRIVATE FIXTURE NOTE")).toHaveCount(0);

  const editedTitle = `${title} edited`;
  const edited = await studioFetch<Article>(page, `/api/studio/writing-articles/${article.id}`, "PATCH", {
    expected_revision: (published.data as Article).revision,
    title: editedTitle,
  });
  expect(edited.status).toBe(200);
  await page.goto(`/articles/${slug}`);
  await expect(page.getByRole("heading", { name: editedTitle }).first()).toBeVisible();

  const archived = await studioFetch<Article>(page, `/api/studio/writing-articles/${article.id}`, "DELETE", {
    expected_revision: (edited.data as Article).revision,
  });
  expect(archived.status).toBe(200);
  const archivedPage = await page.request.get(`/articles/${slug}`);
  expect(archivedPage.status()).toBe(200);
  expect(await archivedPage.text()).not.toContain(editedTitle);
});
