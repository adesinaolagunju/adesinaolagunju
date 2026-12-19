import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/** Phase R9 part 2: Experience › Organisations (duplicates and merge), jobs grouped by organisation, the skills board. */
const fixture = "http://127.0.0.1:14201";

test.beforeEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });
test.afterEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });

async function seed(request: APIRequestContext) {
  const org = async (name: string, slug: string) => (await (await request.post(`${fixture}/api/v1/admin/career/organizations`,
    { data: { profile: 1, name, slug, website: "", description: "", status: "published", publish_at: "2020-01-01T00:00:00Z" } })).json()).id as number;
  const acme = await org("Acme Ltd", "acme-ltd");
  const dup = await org("ACME Limited", "acme-limited");
  await org("Globex", "globex");
  const job = (role: string, organization: number, start: number, extra: Record<string, unknown> = {}) => request.post(`${fixture}/api/v1/admin/career/experiences`,
    { data: { profile: 1, role, slug: role.toLowerCase().replace(/\s+/g, "-"), organization, start_precision: "year", start_year: start, status: "published", publish_at: "2020-01-01T00:00:00Z", ...extra } });
  await job("Engineer", acme, 2018, { end_precision: "year", end_year: 2020 });
  await job("Lead engineer", dup, 2020, { is_current: true });
  return { acme, dup };
}

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.filter((item) => item.impact === "serious" || item.impact === "critical").map((item) => `${item.id}: ${item.nodes.map((node) => node.target.join(" ")).join(", ")}`);
}

test("Organisations finds the duplicate, merges it, and the jobs end up under one organisation", async ({ page, request }) => {
  const { acme, dup } = await seed(request);
  await signIn(page);
  await page.goto("/admin/experience?tab=organisations");
  await expect(page.getByRole("heading", { name: "1 possible duplicate" })).toBeVisible();
  await page.getByRole("button", { name: /^Review and merge/ }).click();
  const dialog = page.getByRole("dialog", { name: "Merge organisations" });
  await dialog.getByRole("radio", { name: /Acme Ltd/ }).check();
  await expect(dialog).toContainText("1 entry moves to “Acme Ltd”. The other organisation is deleted.");
  await dialog.getByRole("button", { name: "Merge into “Acme Ltd”" }).click();
  await expect(page.getByText("Merged into “Acme Ltd”. 1 entry moved.")).toBeVisible();
  await expect(page.getByRole("heading", { name: /possible duplicate/ })).toHaveCount(0);
  await expect(page.getByText("ACME Limited")).toHaveCount(0);
  await expect(page.getByText("2 jobs", { exact: true })).toBeVisible();
  const jobs = await studioFetch<{ results: { organization: number }[] }>(page, "/api/studio/career-experiences?profile=1");
  expect(jobs.data?.results.map((item) => item.organization)).toEqual([acme, acme]);
  expect(dup).not.toBe(acme);

  await page.getByRole("tab", { name: "Jobs" }).click();
  const group = page.getByRole("region", { name: "Acme Ltd" });
  await expect(group).toContainText("2 roles");
  await expect(group).toContainText("2020 – now");
  await group.getByRole("button", { name: /Add another role here/ }).click();
  await expect(page.getByRole("dialog").getByRole("textbox", { name: /^Organisation/ })).toHaveValue("Acme Ltd");
});

test("the skills board moves a skill by dragging and from the keyboard, and features it", async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => window.localStorage.removeItem("studio:skills-view"));
  await page.goto("/admin/experience?tab=skills");
  const stack = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: /^Stack/ }) });
  const platform = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: /^Platform/ }) });
  await expect(page.getByRole("button", { name: "Board" })).toHaveAttribute("aria-pressed", "true");
  await expect(stack.getByRole("listitem").filter({ hasText: "Django" })).toContainText("Used in 1 project");

  await stack.getByRole("listitem").filter({ hasText: "Django" }).dragTo(platform);
  await expect(page.getByText("“Django” moved to Platform.")).toBeVisible();
  await expect(platform.getByRole("list", { name: "Skills in Platform" })).toContainText("Django");

  const menu = page.getByRole("button", { name: "Actions for Django" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Stack" }).click();
  await expect(page.getByText("“Django” moved to Stack.")).toBeVisible();
  await expect(stack.getByRole("list", { name: "Skills in Stack" })).toContainText("Django");

  await page.getByRole("button", { name: "Featured: Django" }).click();
  await expect(page.getByRole("button", { name: "Featured: Django" })).toHaveAttribute("aria-pressed", "true");
  const saved = await studioFetch<{ results: { id: number; group: number; is_featured: boolean }[] }>(page, "/api/studio/career-skills?profile=1");
  expect(saved.data?.results.find((item) => item.id === 1)).toMatchObject({ group: 1, is_featured: true });

  // The A–Z list is still there, and the choice is remembered.
  await page.getByRole("button", { name: "List" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: /Edit skill Django/ })).toBeVisible();
  await page.evaluate(() => window.localStorage.removeItem("studio:skills-view"));
});

test("the new Experience screens pass axe in light and dark mode", async ({ page, request }) => {
  test.setTimeout(90_000);
  await seed(request);
  await signIn(page);
  for (const tab of ["organisations", "skills", "jobs"]) {
    for (const mode of ["light", "dark"]) {
      await page.evaluate((value) => { window.localStorage.setItem("studio:mode", value); window.localStorage.removeItem("studio:skills-view"); }, mode);
      await page.goto(`/admin/experience?tab=${tab}`);
      await expect(page.getByRole("tab", { name: "Organisations" })).toBeVisible();
      await page.waitForLoadState("networkidle");
      expect(await serious(page), `${tab} in ${mode}`).toEqual([]);
    }
  }
  await page.evaluate(() => window.localStorage.removeItem("studio:mode"));
});
