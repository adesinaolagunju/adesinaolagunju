import { expect, test } from "@playwright/test";
import { signIn } from "../helpers/studio";

/**
 * Phase 6b: the gallery path. Actions for a batch: choose the files (1), give each photo its own alt text (one
 * action per photo), Publish all (1), confirm the publish (1). Three photos: 6 actions.
 */
const PHOTO = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");

test("upload 3 photos, give each its own alt text, publish all, and see each alt on /gallery", async ({ page, request }) => {
  await signIn(page);
  const suffix = Date.now().toString(36);
  const alts = [`Harbour at dawn ${suffix}`, `Market stalls ${suffix}`, `River crossing ${suffix}`];
  let actions = 0;

  await page.goto("/admin/gallery");
  await page.locator('input[type="file"][multiple]').setInputFiles(
    alts.map((_, index) => ({ name: `photo-${index + 1}.png`, mimeType: "image/png", buffer: PHOTO })));
  actions += 1;
  await expect(page.getByRole("article", { name: /Photo 3: photo-3\.png/ })).toBeVisible();

  for (const [index, alt] of alts.entries()) {
    await page.getByRole("article", { name: new RegExp(`Photo ${index + 1}: photo-${index + 1}\\.png`) }).getByLabel(/Alt text/).fill(alt);
    actions += 1;
  }

  await page.getByRole("button", { name: "Publish all", exact: true }).click();
  actions += 1;
  await page.getByRole("dialog").getByRole("button", { name: "Publish all", exact: true }).click();
  actions += 1;
  await expect(page.getByText("3 photos published.")).toBeVisible();
  expect(actions).toBe(6);

  await expect.poll(async () => {
    const html = await (await request.get("/gallery")).text();
    return alts.every((alt) => html.includes(`alt="${alt}"`));
  }, { timeout: 30_000 }).toBe(true);
});
