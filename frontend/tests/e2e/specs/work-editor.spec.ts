import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/**
 * Phase 6b: the case-study path, counted. New case study (1), title (2), category and role (required, 3-4), then
 * Add section Problem, its text,
 * Add section Solution (5), its text (6), + Add a new technology (7), its name (8), Add technology (9, it is ticked), Publish (10).
 * Technologies are skills: the new one is saved in a skill group and shows on /work/<slug>.
 */
test("create a case study with two sections and one new technology, publish it, and see it at /work/<slug>", async ({ page, request }) => {
  await signIn(page);
  const suffix = Date.now().toString(36);
  const title = `Editor case study ${suffix}`;
  const tech = `Tech ${suffix}`;
  let actions = 0;

  await page.goto("/admin/work");
  await page.getByRole("link", { name: /New case study/ }).first().click();
  actions += 1;
  await page.getByLabel(/^Title/).fill(title);
  actions += 1;
  await page.getByRole("checkbox", { name: "Platform" }).check();
  actions += 1;
  await page.getByLabel(/^Your role/).fill("Engineer");
  actions += 1;
  await page.getByRole("button", { name: "Add section" }).click();
  actions += 1;
  await page.getByLabel(/^Problem text/).fill("Books did not balance at month end.");
  actions += 1;
  await page.getByLabel("Add a section").selectOption({ label: "Solution" });
  await page.getByRole("button", { name: "Add section" }).click();
  actions += 1;
  await page.getByLabel(/^Solution text/).fill("A reconciliation job that matches every entry.");
  actions += 1;
  await page.getByRole("button", { name: "+ Add a new technology" }).click();
  actions += 1;
  await page.getByLabel(/^Technology name/).fill(tech);
  actions += 1;
  await page.getByRole("button", { name: "Add technology" }).click();
  actions += 1;
  await expect(page.getByRole("checkbox", { name: tech })).toBeChecked();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  actions += 1;
  await expect(page.getByText("Case study published.")).toBeVisible();
  expect(actions).toBe(12);

  // Publishing returns to the Work list, where the new case study is listed.
  await expect(page).toHaveURL(/\/admin\/work$/);
  // The row has the title link and an "Edit <title>" button link; match the title link only.
  await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  await page.goto(`/work/${slug}`);
  await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();
  await expect(page.getByText("Books did not balance at month end.")).toBeVisible();
  await expect(page.getByText("A reconciliation job that matches every entry.")).toBeVisible();
  await expect(page.getByText(tech, { exact: true }).first()).toBeVisible();
  expect((await request.get(`/work/${slug}`)).status()).toBe(200);
});

test("publishing without the required fields highlights them instead of failing silently", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/work/new");
  await page.getByLabel(/^Title/).fill("Needs details");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Please correct the highlighted fields.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Platform" })).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel(/^Your role/)).toHaveAttribute("aria-invalid", "true");
  // The first category box (A to Z) gets focus. Other specs may add groups that sort before Platform.
  await expect(page.getByRole("group", { name: /^Categories/ }).getByRole("checkbox").first()).toBeFocused();
  await page.screenshot({ path: "test-results/work-required.png" });
});
