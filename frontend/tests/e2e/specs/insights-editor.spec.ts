import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/**
 * Phase 6b: the article path, counted. Each step below is one owner action:
 * 1 New article · 2 title · 3 body · 4 Publish. Topic, cover and tags are optional and not used here.
 */
test("publish an article in four actions and see it on /insights/<slug>", async ({ page }) => {
  await signIn(page);
  const suffix = Date.now().toString(36);
  const title = `Editor article ${suffix}`;
  const actions: string[] = [];

  await page.goto("/admin/insights");
  await page.getByRole("link", { name: "New article" }).click();
  actions.push("New article");
  await page.getByLabel(/^Title/).fill(title);
  actions.push("title");
  await page.locator(".ProseMirror").first().click();
  await page.keyboard.type("Body written in the Studio, for the public page.");
  actions.push("body");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  actions.push("Publish");
  expect(actions).toHaveLength(4);

  await expect(page.getByText(/^Published\.$/)).toBeVisible();
  const slug = await page.getByLabel(/Address \(slug\)/).inputValue();
  expect(slug).toMatch(/^editor-article-/);
  await page.goto(`/insights/${slug}`);
  await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();
  await expect(page.getByText("Body written in the Studio, for the public page.")).toBeVisible();
});
