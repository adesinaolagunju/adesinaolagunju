import { expect, test } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/** Phase R8 part 2: the shared Studio list (cards or table, chips, filters, ⋯ menu, bulk). */
const fixture = "http://127.0.0.1:14201";

// Other specs edit the fixture (portfolio-edit renames the project), so start and finish from a clean copy.
test.beforeEach(async ({ request }) => {
  await request.post(`${fixture}/__fixture/reset`);
});
test.afterEach(async ({ request }) => {
  await request.post(`${fixture}/__fixture/reset`);
});

test("Work opens as cards; the ⋯ menu features a case study and links to the live page", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/work");
  const list = page.getByRole("region", { name: "Case studies" });
  await expect(list.getByRole("button", { name: "Cards" })).toHaveAttribute("aria-pressed", "true");
  await expect(list.getByRole("button", { name: "Live 1" })).toBeVisible();
  await list.getByRole("button", { name: "More actions for Fixture project" }).click();
  await expect(page.getByRole("menuitem", { name: "View on site" })).toHaveAttribute("href", "/work/fixture-project");
  await page.getByRole("menuitem", { name: "Feature", exact: true }).click();
  await expect(page.getByText("Feature done.")).toBeVisible();
  await expect(list.getByRole("img", { name: "Featured" })).toBeVisible();
  const saved = await studioFetch<{ featured: boolean }>(page, "/api/studio/portfolio-projects/1");
  expect(saved.data?.featured).toBe(true);
});

test("the view choice is remembered, and Table shows status chips", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/work");
  const list = page.getByRole("region", { name: "Case studies" });
  await list.getByRole("button", { name: "Table" }).click();
  await expect(list.getByRole("table")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region", { name: "Case studies" }).getByRole("table")).toBeVisible();
  await expect(page.getByRole("region", { name: "Case studies" }).getByRole("cell", { name: "Live" })).toBeVisible();
});

test("Insights: search, clear filters and bulk unpublish with confirmation", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/insights");
  const list = page.getByRole("region", { name: "Articles" });
  await list.getByRole("searchbox", { name: "Search" }).fill("no such article");
  await expect(list.getByText("No items match these filters.")).toBeVisible();
  await list.getByRole("button", { name: "Clear filters" }).click();
  await expect(list.getByRole("link", { name: "Fixture article", exact: true })).toBeVisible();
  await list.getByRole("checkbox", { name: "Select Fixture article" }).check();
  await expect(list.getByText("1 selected")).toBeVisible();
  await list.getByRole("group", { name: "Bulk actions" }).getByRole("button", { name: "Unpublish" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Unpublish" }).click();
  await expect(page.getByText("Unpublish done.")).toBeVisible();
  await expect(list.getByRole("button", { name: /^Draft \d+$/ })).toBeVisible();
});

test("an empty list explains what the content is for and where it appears", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/testimonials");
  await expect(page.getByRole("heading", { name: "Add your first testimonial" })).toBeVisible();
  await expect(page.getByText(/Testimonials appear on your home page/)).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("the view buttons keep their names and nothing scrolls sideways", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/insights");
    const list = page.getByRole("region", { name: "Articles" });
    await expect(list.getByRole("button", { name: "Table" })).toBeVisible();
    await list.getByRole("button", { name: "Table" }).click();
    await expect(list.getByRole("table")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
});
