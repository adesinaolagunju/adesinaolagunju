import { expect, test } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/**
 * Services: tick several related case studies and create a new enquiry type from the editor. /services links every
 * ticked case study, and Discuss your project preselects the new type on the contact form.
 */
test("several related case studies and a new enquiry type show on /services and the contact form", async ({ page }) => {
  await signIn(page);
  const second = `Second case ${Date.now().toString(36)}`;
  const created = await studioFetch<{ id: number; slug: string }>(page, "/api/studio/portfolio-projects", "POST", {
    profile: 1, title: second, slug: second.toLowerCase().replace(/[^a-z0-9]+/g, "-"), categories: [2], role: "Engineer", status: "published" });
  expect(created.status).toBe(201);

  await page.goto("/admin/services");
  await page.getByRole("link", { name: "Fixture service", exact: true }).click();
  const related = page.getByRole("group", { name: "Related case studies" });
  await related.getByRole("checkbox", { name: "Fixture project" }).check();
  await related.getByRole("checkbox", { name: second }).check();
  await expect(related).toContainText("2 selected.");

  await page.getByRole("button", { name: "+ New enquiry type" }).click();
  await page.getByLabel(/^Enquiry type name/).fill("Consulting retainer");
  await page.getByRole("button", { name: "Add enquiry type" }).click();
  // The new type is chosen at once, and sits in A to Z order with Other last.
  const select = page.getByLabel(/^Enquiry type/).first();
  await expect(select).toHaveValue("consulting_retainer");
  const labels = await select.locator("option").allTextContents();
  expect(labels.indexOf("Consulting retainer")).toBe(labels.indexOf("Collaboration") + 1);
  expect(labels.at(-1)).toBe("Other");

  await page.getByRole("button", { name: "Update", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true }).first()).toBeVisible();

  await page.goto("/services");
  await expect(page.getByRole("link", { name: "Fixture project", exact: true })).toHaveAttribute("href", "/work/fixture-project");
  await expect(page.getByRole("link", { name: second, exact: true })).toBeVisible();
  // R7: the hero also has a "Discuss your project" button (to /contact); use the service card's own link.
  await page.locator("#service-fixture-service").getByRole("link", { name: /Discuss your project/ }).click();
  await expect(page).toHaveURL(/type=consulting_retainer/);
  await expect(page.getByLabel("Enquiry type")).toHaveValue("consulting_retainer");
  await expect(page.getByLabel("Enquiry type").locator("option:checked")).toHaveText("Consulting retainer");
});
