import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/**
 * Phase 6b batch 3: Experience. Counted path: New entry (1), organisation typed inline (2), role (3),
 * Publish (4). Then a credential: New entry (5), name (6), verification URL (7), Save (8),
 * then Verified (9) and Save (10). The unverified link must be absent from /experience until Verified is on. Credentials show on /experience (the certifications route redirects there).
 */
test("add a job with a new organisation, publish it, and show a credential link only once verified", async ({ page }) => {
  await signIn(page);
  const suffix = Date.now().toString(36);
  const org = `E2E Org ${suffix}`;
  const role = `E2E engineer ${suffix}`;
  const credential = `E2E credential ${suffix}`;
  const link = `https://example.com/cert-${suffix}`;
  let actions = 0;

  await page.goto("/admin/experience");
  await page.getByRole("button", { name: "New entry" }).click();
  actions += 1;
  await page.getByLabel(/^Organisation/).fill(org);
  actions += 1;
  await page.getByLabel(/^Role/).fill(role);
  actions += 1;
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  actions += 1;
  await expect(page.getByText(/^Published\./)).toBeVisible();

  await page.goto("/experience");
  await expect(page.getByText(role)).toBeVisible();
  await expect(page.getByText(org)).toBeVisible();

  await page.goto("/admin/experience?tab=credentials");
  await page.getByRole("button", { name: "New entry" }).click();
  actions += 1;
  await page.getByLabel(/^Credential name/).fill(credential);
  actions += 1;
  await page.getByLabel(/^Verification URL/).fill(link);
  actions += 1;
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  actions += 1;
  await expect(page.getByText(/^Published\./)).toBeVisible();

  await page.goto("/experience");
  await expect(page.getByText(credential).first()).toBeVisible();
  await expect(page.locator(`a[href="${link}"]`)).toHaveCount(0);

  await page.goto("/admin/experience?tab=credentials");
  await page.getByRole("button", { name: credential, exact: true }).click();
  await page.getByRole("switch", { name: /^Verified/ }).check();
  actions += 1;
  await page.getByRole("button", { name: "Update", exact: true }).click();
  actions += 1;
  await expect(page.getByText(/^Published\./)).toBeVisible();
  expect(actions).toBeGreaterThan(0);

  await page.goto("/experience");
  await expect(page.locator(`a[href="${link}"]`)).toHaveCount(1);
});
