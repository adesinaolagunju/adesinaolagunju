import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Phase R8: Studio shell v2 (sidebar, top bar, command palette, dark mode, mobile drawer) and Dashboard v2. */
const fixture = "http://127.0.0.1:14201";

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).slice(0, 3).join(", ")}`);
}

test.afterAll(async ({ request }) => {
  await request.post(`${fixture}/__fixture/reset`);
});

test("the command palette opens with Ctrl+K and goes to a screen", async ({ page }) => {
  await signIn(page);
  await page.keyboard.press("Control+k");
  const dialog = page.getByRole("dialog", { name: "Search the Studio" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("combobox", { name: "Search screens and actions" }).fill("colours");
  // Keywords match: "colours" finds Appearance.
  await expect(dialog.getByRole("option", { name: /Appearance/ })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/appearance$/);
  await expect(page.locator(".studio-topbar-title")).toHaveText("Appearance");
});

test("the sidebar collapses to icons, keeps names for assistive technology and remembers it", async ({ page }) => {
  await signIn(page);
  const nav = page.getByRole("navigation", { name: "Studio navigation" });
  await page.getByRole("button", { name: "Collapse navigation" }).click();
  await expect(page.locator(".studio-wrap")).toHaveAttribute("data-collapsed", "true");
  await expect(nav.getByRole("link", { name: "Work", exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Expand navigation" })).toBeVisible();
  await page.getByRole("button", { name: "Expand navigation" }).click();
  await expect(page.locator(".studio-wrap")).not.toHaveAttribute("data-collapsed", "true");
});

test("the Studio has its own dark mode, applied to menus too, and remembered", async ({ page }) => {
  await signIn(page);
  const theme = page.locator(".studio-theme");
  await page.getByRole("button", { name: /^Studio theme:/ }).click();
  await page.getByRole("menuitem", { name: "Dark" }).click();
  await expect(theme).toHaveAttribute("data-studio-mode", "dark");
  const background = await page.locator(".studio-sidebar").evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(background).toBe("rgb(22, 33, 58)");
  await page.reload();
  await expect(theme).toHaveAttribute("data-studio-mode", "dark");
  // A menu renders inside the themed Studio, so it is dark as well.
  await page.getByRole("button", { name: /^Account menu for/ }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "Sign out", exact: true })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Sign out everywhere" })).toBeVisible();
  expect(await menu.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe("rgb(22, 33, 58)");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Studio theme:/ }).click();
  await page.getByRole("menuitem", { name: "Light" }).click();
  await expect(theme).toHaveAttribute("data-studio-mode", "light");
});

test("the save state follows unsaved edits", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/insights/new");
  await expect(page.locator(".studio-save-state")).toHaveText("All changes saved");
  await page.getByRole("form", { name: "Article" }).getByRole("textbox", { name: /^Title/ }).fill("Unsaved R8 title");
  await expect(page.locator(".studio-save-state")).toHaveText("Unsaved changes");
});

test("notifications list unread messages and Needs attention", async ({ page }) => {
  await signIn(page);
  await page.getByRole("button", { name: /^Notifications, \d+ new$/ }).click();
  const panel = page.getByRole("dialog", { name: "Notifications" });
  await expect(panel.getByRole("link", { name: /unread message/ })).toHaveAttribute("href", "/admin/inbox");
  await panel.getByRole("link", { name: /need(s)? attention/ }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard#needs-attention$/);
});

test("Dashboard v2: profile strength with links to fix, content counts and quick create", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  const strength = page.getByRole("region", { name: /^(Complete|Strong|Getting there|Just started)/ });
  await expect(strength.getByText("Next steps")).toBeVisible();
  await expect(strength.getByRole("link", { name: "Add a portrait photo" })).toHaveAttribute("href", "/admin/profile");
  const content = page.getByRole("region", { name: "Your content" });
  await expect(content.getByRole("link", { name: /Case studies/ })).toHaveAttribute("href", "/admin/work");
  await expect(content.getByRole("link", { name: /Skills/ })).toContainText("2");
  const quick = page.getByRole("region", { name: "Quick create" });
  await expect(quick.getByRole("link", { name: "New article" })).toHaveAttribute("href", "/admin/insights/new");
});

test("the Studio passes axe (contrast included) in light and dark mode", async ({ page }) => {
  // 14 axe runs; the default 30 s is too tight since the editor gained its side panel (R9).
  test.setTimeout(90_000);
  await signIn(page);
  for (const path of ["/admin/dashboard", "/admin/inbox", "/admin/work/new", "/admin/appearance", "/admin/work", "/admin/insights", "/admin/services"]) {
    for (const mode of ["light", "dark"]) {
      await page.evaluate((value) => window.localStorage.setItem("studio:mode", value), mode);
      await page.goto(path);
      await expect(page.locator(".studio-theme")).toHaveAttribute("data-studio-mode", mode);
      await expect(page.locator("#studio-content h1").first()).toBeVisible();
      expect(await serious(page), `${path} in ${mode}`).toEqual([]);
    }
  }
  await page.evaluate(() => window.localStorage.removeItem("studio:mode"));
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the drawer and the bottom bar replace the sidebar", async ({ page }) => {
    await signIn(page);
    await expect(page.getByRole("navigation", { name: "Studio navigation" })).toBeHidden();
    const bar = page.getByRole("navigation", { name: "Studio shortcuts" });
    await expect(bar.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const drawer = page.getByRole("dialog", { name: "Studio menu" });
    await drawer.getByRole("navigation", { name: "Mobile studio navigation" }).getByRole("link", { name: "Services" }).click();
    await expect(page).toHaveURL(/\/admin\/services$/);
    await expect(drawer).toBeHidden();
    await bar.getByRole("button", { name: "New" }).click();
    await expect(page.getByRole("menuitem", { name: "New case study" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
