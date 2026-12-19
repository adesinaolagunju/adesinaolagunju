import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Phase R11 part 1: Settings › Import & export. */
const fixture = "http://127.0.0.1:14201";
const RESUME = Buffer.from(JSON.stringify({ work: [{ name: "Acme Ltd", position: "Lead engineer", startDate: "2021-03" }] }));

test.beforeEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });
test.afterEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.filter((item) => item.impact === "serious" || item.impact === "critical").map((item) => `${item.id}: ${item.nodes.map((node) => node.target.join(" ")).join(", ")}`);
}

async function choose(page: Page, name: string, buffer: Buffer, mimeType: string) {
  const input = page.getByLabel("File to import");
  await expect(input).toBeEnabled();
  await input.setInputFiles({ name, mimeType, buffer });
}

test("a résumé file is read, reviewed and imported as drafts", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/settings?tab=data");
  await expect(page.getByRole("heading", { name: "Import your résumé" })).toBeVisible();
  await choose(page, "resume.json", RESUME, "application/json");
  await expect(page.getByText("4 items found: 2 new, 1 already in your Studio, 1 cannot be imported.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Lead engineer/ })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Django/ })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: /Old cert/ })).toBeDisabled();
  await page.getByRole("button", { name: "Import 2 as drafts" }).click();
  // The toast says the same, so the result box is the status with the links.
  const result = page.getByRole("status").filter({ hasText: "Imported as private drafts: 1 job, 1 language. 1 new organisation added." })
    .filter({ has: page.getByRole("link", { name: "Jobs" }) });
  await expect(result).toBeVisible();
  await expect(result.getByText(/also need their switch turned on/)).toBeVisible();
  const state = await (await page.request.get(`${fixture}/__e2e/state`)).json() as { career: { experiences: { role: string; status: string }[] } };
  expect(state.career.experiences).toEqual([expect.objectContaining({ role: "Lead engineer", status: "draft" })]);
  await result.getByRole("link", { name: "Jobs" }).click();
  await expect(page).toHaveURL(/\/admin\/experience\?tab=jobs/);
  await expect(page.getByText("Lead engineer").first()).toBeVisible();
});

test("a file that cannot be read says why, and the downloads are offered", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/settings?tab=data");
  await choose(page, "photos.zip", Buffer.from("PK"), "application/zip");
  await expect(page.getByRole("region", { name: "Import your résumé" }).getByRole("alert")).toHaveText(/No LinkedIn files found in this ZIP/);

  const everything = page.getByRole("link", { name: "Download everything" });
  await expect(everything).toHaveAttribute("href", "/api/studio/export?profile=1&kind=all");
  await page.getByLabel(/Include inbox messages/).check();
  await expect(everything).toHaveAttribute("href", "/api/studio/export?profile=1&kind=all&messages=1");
  const download = page.waitForEvent("download");
  await everything.click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("fixture-site-export-2026-12-19.json");
  const resume = await page.request.get("/api/studio/export?profile=1&kind=resume");
  expect(resume.headers()["content-disposition"]).toBe('attachment; filename="fixture-resume.json"');
  expect((await page.request.get("/api/studio/export?profile=1&kind=passwords")).status()).toBe(400);
});

test("Import & export passes axe in light and dark mode", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  for (const mode of ["light", "dark"]) {
    await page.evaluate((value) => window.localStorage.setItem("studio:mode", value), mode);
    await page.goto("/admin/settings?tab=data");
    await choose(page, "resume.json", RESUME, "application/json");
    await expect(page.getByRole("checkbox", { name: /Lead engineer/ })).toBeVisible();
    expect(await serious(page), `import review in ${mode}`).toEqual([]);
  }
  await page.evaluate(() => window.localStorage.removeItem("studio:mode"));
});
