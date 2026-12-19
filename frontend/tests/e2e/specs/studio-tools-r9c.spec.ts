import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Phase R9 part 3: the timeline editor, bulk certificates, batch defaults for photos, and draft recovery. */
const fixture = "http://127.0.0.1:14201";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test.beforeEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });
test.afterEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.filter((item) => item.impact === "serious" || item.impact === "critical").map((item) => `${item.id}: ${item.nodes.map((node) => node.target.join(" ")).join(", ")}`);
}

test("the timeline reads oldest first and adds a milestone between two with a year that fits", async ({ page, request }) => {
  // The fixture has "Fixture milestone" in 2020; add one in 2012.
  await request.post(`${fixture}/api/v1/admin/identity`, { data: { profile: 1, kind: "milestone", slug: "first-job", title: "First job", status: "published",
    is_private: false, date_precision: "year", year: 2012 }, headers: { Authorization: "Bearer fixture-access" } });
  await signIn(page);
  await page.goto("/admin/profile#timeline");
  const timeline = page.getByRole("list", { name: "Timeline, oldest first" });
  await expect(timeline.locator(".timeline-title")).toHaveText(["First job", "Fixture milestone"]);
  await expect(timeline.locator(".timeline-date")).toHaveText(["2012", "2020"]);

  await timeline.getByRole("button", { name: "Add a milestone here" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a milestone" });
  await expect(dialog.getByLabel("Date precision")).toHaveValue("year");
  await expect(dialog.getByLabel("Date", { exact: true })).toHaveValue("2016");
  await dialog.getByLabel(/^Milestone/).fill("Moved to Lagos");
  await dialog.getByRole("button", { name: "Save section" }).click();
  await expect(timeline.locator(".timeline-title")).toHaveText(["First job", "Moved to Lagos", "Fixture milestone"]);
});

test("several certificates become draft credentials in one go", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/experience?tab=credentials");
  const section = page.getByRole("region", { name: /Add several certificates/ });
  const chooser = page.waitForEvent("filechooser");
  await section.getByRole("button", { name: "Choose files" }).click();
  await (await chooser).setFiles([
    { name: "aws-cloud-practitioner.png", mimeType: "image/png", buffer: PNG },
    { name: "first-aid-2022.png", mimeType: "image/png", buffer: PNG },
  ]);
  await expect(section.getByLabel("Credential name for certificate 1")).toHaveValue("Aws cloud practitioner");
  await section.getByLabel("Issuer for certificate 1").fill("Amazon Web Services");
  await section.getByLabel("Year issued for certificate 1").fill("2023");
  await section.getByRole("button", { name: "Create 2 drafts" }).click();
  await expect(page.getByText("2 credentials created as private drafts.")).toBeVisible();
  await expect(section.getByRole("table")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Aws cloud practitioner" })).toBeVisible();
  await expect(page.getByRole("button", { name: "First aid 2022" })).toBeVisible();
  const state = await (await page.request.get(`${fixture}/__e2e/state`)).json() as {
    career: { credentials: { title: string; status: string; organization: number | null; issued_year: number | null; media_asset_id?: number }[]; organizations: { id: number; name: string }[] } };
  const aws = state.career.credentials.find((item) => item.title === "Aws cloud practitioner");
  expect(aws).toMatchObject({ status: "draft", issued_year: 2023 });
  expect(state.career.organizations.find((org) => org.id === aws?.organization)?.name).toBe("Amazon Web Services");
});

test("a batch of photos gets one album and location for all", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/gallery");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choose files" }).click();
  await (await chooser).setFiles([
    { name: "summit-stage.png", mimeType: "image/png", buffer: PNG },
    { name: "summit-crowd.png", mimeType: "image/png", buffer: Buffer.concat([PNG, Buffer.from([0])]) },
  ]);
  const batch = page.getByRole("group", { name: "For every photo in this batch" });
  await batch.getByLabel("Album for all photos").selectOption({ label: "Fixture album" });
  await batch.getByRole("button", { name: "Apply album to all" }).click();
  await batch.getByLabel(/^Location for all photos/).fill("Lagos");
  await batch.getByRole("button", { name: "Apply location to all" }).click();
  for (const name of ["summit-stage.png", "summit-crowd.png"]) {
    const card = page.getByRole("article", { name: new RegExp(name) });
    await expect(card.getByLabel("Album", { exact: true })).toHaveValue("1");
    await expect(card.getByLabel("Location", { exact: true })).toHaveValue("Lagos");
  }
});

test("unsaved case-study edits are offered back after the page is reloaded", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/work/1");
  await page.getByLabel(/^Summary/).fill("A summary I had not saved yet.");
  // The copy is written a moment after the last change.
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem("studio:draft:work:1") ?? "")).toContain("A summary I had not saved yet.");
  await page.reload();
  const offer = page.getByRole("region", { name: "Unsaved changes found" });
  await expect(offer).toContainText("not saved (at ");
  await expect(page.getByLabel(/^Summary/)).toHaveValue("Fixture project summary.");
  await offer.getByRole("button", { name: "Restore them" }).click();
  await expect(page.getByLabel(/^Summary/)).toHaveValue("A summary I had not saved yet.");
  await expect(offer).toHaveCount(0);
  // Saving removes the copy.
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem("studio:draft:work:1"))).toBeNull();
  await page.reload();
  await expect(page.getByRole("region", { name: "Unsaved changes found" })).toHaveCount(0);
});

test("the timeline and the bulk certificate table pass axe in light and dark mode", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  for (const mode of ["light", "dark"]) {
    await page.evaluate((value) => window.localStorage.setItem("studio:mode", value), mode);
    await page.goto("/admin/profile#timeline");
    await expect(page.getByRole("list", { name: "Timeline, oldest first" })).toBeVisible();
    expect(await serious(page), `profile in ${mode}`).toEqual([]);
    await page.goto("/admin/experience?tab=credentials");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("region", { name: /Add several certificates/ }).getByRole("button", { name: "Choose files" }).click();
    await (await chooser).setFiles([{ name: "certificate.png", mimeType: "image/png", buffer: PNG }]);
    await expect(page.getByRole("table")).toBeVisible();
    expect(await serious(page), `credentials in ${mode}`).toEqual([]);
  }
  await page.evaluate(() => window.localStorage.removeItem("studio:mode"));
});
