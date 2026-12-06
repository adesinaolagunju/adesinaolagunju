import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/**
 * Phase 6b: the case-study path, counted. New case study (1), title (2), Add section Problem (3), its text (4),
 * Add section Solution (5), its text (6), New technology typed (7), Add technology (8), tick it (9), Publish (10).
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
  await page.getByRole("button", { name: "Add section" }).click();
  actions += 1;
  await page.getByLabel(/^Problem text/).fill("Books did not balance at month end.");
  actions += 1;
  await page.getByLabel("Add a section").selectOption({ label: "Solution" });
  await page.getByRole("button", { name: "Add section" }).click();
  actions += 1;
  await page.getByLabel(/^Solution text/).fill("A reconciliation job that matches every entry.");
  actions += 1;
  await page.getByLabel(/^New technology/).fill(tech);
  actions += 1;
  await page.getByRole("button", { name: "Add technology" }).click();
  actions += 1;
  await page.getByRole("checkbox", { name: tech }).check();
  actions += 1;
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  actions += 1;
  await expect(page.getByText("Case study published.")).toBeVisible();
  expect(actions).toBe(10);

  const slug = await page.getByLabel(/Address \(slug\)/).inputValue();
  await page.goto(`/work/${slug}`);
  await expect(page.getByRole("heading", { name: title }).first()).toBeVisible();
  await expect(page.getByText("Books did not balance at month end.")).toBeVisible();
  await expect(page.getByText("A reconciliation job that matches every entry.")).toBeVisible();
  expect((await request.get(`/work/${slug}`)).status()).toBe(200);
});
