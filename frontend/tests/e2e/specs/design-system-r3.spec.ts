import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Phase R3: the shared component library on the public site and the Studio preview page. */

async function serious(page: Page, include?: string) {
  let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
  if (include) builder = builder.include(include);
  const results = await builder.analyze();
  return results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.impact}: ${violation.id} (${violation.nodes.length} nodes) ${violation.help} ${violation.nodes.map((node) => node.target.join(" ")).slice(0, 3).join(", ")}`);
}

test.describe("dark mode: public pages pass axe (contrast included)", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => { try { localStorage.setItem("site-colour-mode", "dark"); } catch { /* storage off */ } });
  });
  for (const path of ["/", "/about", "/work", "/work/fixture-project", "/services", "/insights", "/insights/fixture-article",
    "/gallery", "/experience", "/initiatives", "/contact", "/search?q=fixture"]) {
    test(`${path} in dark mode`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await expect(page.locator("#main-content")).toBeVisible();
      expect(await serious(page)).toEqual([]);
    });
  }

  test("the lightbox and the search palette are themed and pass axe in dark mode", async ({ page }) => {
    await page.goto("/gallery");
    await page.getByRole("button", { name: "Open Fixture photograph" }).click();
    const lightbox = page.getByRole("dialog", { name: "Image lightbox" });
    await expect(lightbox).toBeVisible();
    // Rendered inside the themed wrapper, so it uses the dark tokens.
    expect(await lightbox.evaluate((element) => Boolean(element.closest(".site-theme")))).toBe(true);
    expect(await serious(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Search", exact: true }).first().click();
    await expect(page.getByRole("dialog", { name: "Search the site" })).toBeVisible();
    expect(await serious(page)).toEqual([]);
  });
});

test("the search palette offers the menu pages, suggestions, and the full results page", async ({ page }) => {
  await page.goto("/");
  const opener = page.getByRole("button", { name: "Search", exact: true }).first();
  await opener.click();
  const palette = page.getByRole("dialog", { name: "Search the site" });
  await expect(palette.getByRole("option", { name: "About" })).toBeVisible();
  await page.getByLabel("Search terms").fill("abo");
  await expect(palette.getByRole("option", { name: "About" })).toBeVisible();
  await page.getByLabel("Search terms").fill("fixture");
  await expect(palette.getByRole("option", { name: "Search for “fixture”" })).toBeVisible();
  await expect(palette.getByRole("option", { name: /Fixture/ }).first()).toBeVisible();
  await expect(palette.getByRole("option", { name: "About" })).toHaveCount(0);
  await page.getByLabel("Search terms").press("Enter");
  await expect(page).toHaveURL(/\/search\?q=fixture$/);
  await expect(palette).toHaveCount(0);
});

test("the certificate viewer is a named dialog that returns focus to its button", async ({ page }) => {
  await page.goto("/experience#credentials");
  const view = page.getByRole("button", { name: /^View certificate/ }).first();
  await view.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close certificate viewer" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(view).toBeFocused();
});

test.describe("Studio ▸ Components", () => {
  test("shows every component in the published theme, in light and dark, and the overlays behave", async ({ page }) => {
    await signIn(page);
    await page.goto("/admin/appearance");
    await page.getByRole("link", { name: "See every component in your published theme" }).click();
    await expect(page).toHaveURL(/\/admin\/design-system$/);
    await expect(page.getByRole("heading", { name: "Components", level: 1 })).toBeVisible();
    for (const name of ["Buttons", "Icon buttons", "Badges and chips", "Cards", "Forms", "Tabs", "Device frames", "Carousel", "Reading text"]) {
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    }
    expect(await serious(page, ".ds-preview")).toEqual([]);

    // Dialog: named, Escape closes, focus returns.
    const openDialog = page.getByRole("button", { name: "Open a dialog" });
    await openDialog.click();
    await expect(page.getByRole("dialog", { name: "Remove this photo?" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(openDialog).toBeFocused();

    // Lightbox: Next moves, the counter updates.
    await page.getByRole("button", { name: "Open the lightbox" }).click();
    const lightbox = page.getByRole("dialog", { name: "Image lightbox" });
    await expect(lightbox.getByText("1 of 3")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(lightbox.getByText("2 of 3")).toBeVisible();
    await page.keyboard.press("Escape");

    // Tooltip when an icon-only button is reached with the keyboard.
    await page.getByRole("button", { name: "Search", exact: true }).focus();
    await page.keyboard.press("Tab");
    // exact: the Studio top bar (R8) has its own "Notifications, N new" button.
    await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeFocused();
    // Radix shows the styled box and keeps a screen-reader copy (role="tooltip", visually hidden).
    await expect(page.locator(".ui-tooltip")).toBeVisible();
    await expect(page.locator(".ui-tooltip")).toContainText("Notifications");
    await expect(page.getByRole("tooltip", { name: "Notifications" })).toBeAttached();

    // Dark preview uses the dark tokens and still passes axe.
    await page.getByRole("radio", { name: "Dark" }).click();
    await expect(page.locator(".ds-preview")).toHaveCSS("color-scheme", "dark");
    expect(await serious(page, ".ds-preview")).toEqual([]);
  });
});
