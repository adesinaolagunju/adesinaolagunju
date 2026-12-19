import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Phase R9 part 1: the editor side panel (checks, search and share previews), the live preview frame and Ctrl+S. */
const fixture = "http://127.0.0.1:14201";

test.beforeEach(async ({ request }) => {
  await request.post(`${fixture}/__fixture/reset`);
});
test.afterEach(async ({ request }) => {
  await request.post(`${fixture}/__fixture/reset`);
});
test.use({ viewport: { width: 1440, height: 900 } });

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.filter((item) => item.impact === "serious" || item.impact === "critical").map((item) => `${item.id}: ${item.nodes.map((node) => node.target.join(" ")).join(", ")}`);
}

test("the case-study editor has a Details panel with checks and search and share previews", async ({ page }) => {
  await signIn(page);
  await page.evaluate(() => window.localStorage.removeItem("studio:editor-panel"));
  await page.goto("/admin/work/1");
  const panel = page.getByRole("complementary", { name: "Details and preview" });
  await expect(panel.getByRole("tab", { name: "Details" })).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByRole("heading", { name: "Checks" })).toBeVisible();
  await expect(panel.getByRole("figure", { name: "Search result preview" })).toContainText("/work/fixture-project");
  // The search preview follows the form as you type.
  await panel.getByLabel(/^Search title/).fill("A sharper title");
  await expect(panel.getByRole("figure", { name: "Search result preview" })).toContainText("A sharper title");
  await expect(panel.getByRole("figure", { name: "Link preview when shared" })).toContainText("A sharper title");
  // The panel sits beside the form, not under it.
  const form = await page.getByRole("form", { name: "Case study" }).boundingBox();
  const side = await panel.boundingBox();
  expect(side!.x).toBeGreaterThan(form!.x + form!.width - 1);
});

test("the Preview tab shows the saved case study as the public page will, and reloads after Ctrl+S", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/work/1");
  const panel = page.getByRole("complementary", { name: "Details and preview" });
  await panel.getByRole("tab", { name: "Preview" }).click();
  const frame = page.frameLocator('iframe[title="Preview of the saved page"]');
  await expect(frame.getByRole("heading", { level: 1, name: "Fixture project" })).toBeVisible();
  await expect(frame.getByRole("note")).toHaveText("Preview of the saved version. Not public.");
  await expect(panel.getByText("Showing the saved version.")).toBeVisible();

  await page.getByLabel(/^Title/).fill("Fixture project renamed");
  await expect(panel.getByText(/You have unsaved changes/)).toBeVisible();
  await page.keyboard.press("Control+s");
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/work\/1$/);
  await expect(frame.getByRole("heading", { level: 1, name: "Fixture project renamed" })).toBeVisible();
  // The choice of tab is remembered.
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Details and preview" }).getByRole("tab", { name: "Preview" })).toHaveAttribute("aria-selected", "true");
  await page.evaluate(() => window.localStorage.removeItem("studio:editor-panel"));
});

test("the article preview shows the saved article in the site theme", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/insights/1");
  const panel = page.getByRole("complementary", { name: "Details and preview" });
  await expect(panel.getByRole("heading", { name: "Checks" })).toBeVisible();
  await panel.getByRole("tab", { name: "Preview" }).click();
  const frame = page.frameLocator('iframe[title="Preview of the saved page"]');
  await expect(frame.getByRole("heading", { level: 1, name: "Fixture article" })).toBeVisible();
  await expect(frame.getByText("Fixture body.")).toBeVisible();
  await expect(frame.locator(".site-theme").first()).toBeVisible();
  await page.evaluate(() => window.localStorage.removeItem("studio:editor-panel"));
});

test("only the preview pages may be framed, and only by the site itself", async ({ page, request }) => {
  await signIn(page);
  const embed = await page.request.get("/admin/embed/work/1");
  expect(embed.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect(embed.headers()["content-security-policy"]).toContain("frame-ancestors 'self'");
  expect(embed.headers()["cache-control"]).toContain("no-store");
  const studio = await request.get("/admin/work");
  expect(studio.headers()["x-frame-options"]).toBe("DENY");
  expect(studio.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  // Signed out, the preview shows a message and no content.
  const signedOut = await request.get("/admin/embed/work/1");
  expect(await signedOut.text()).not.toContain("Fixture project</h1>");
});

test("the editors with the side panel pass axe in light and dark mode", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  for (const path of ["/admin/work/1", "/admin/insights/1"]) {
    for (const mode of ["light", "dark"]) {
      await page.evaluate((value) => { window.localStorage.setItem("studio:mode", value); window.localStorage.removeItem("studio:editor-panel"); }, mode);
      await page.goto(path);
      await expect(page.getByRole("complementary", { name: "Details and preview" }).getByRole("heading", { name: "Checks" })).toBeVisible();
      expect(await serious(page), `${path} in ${mode}`).toEqual([]);
    }
  }
  await page.evaluate(() => window.localStorage.removeItem("studio:mode"));
});
