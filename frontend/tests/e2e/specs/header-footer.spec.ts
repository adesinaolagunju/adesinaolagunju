import { expect, test, type Page } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/** Phase R4: the new header and footer, and Studio ▸ Site ▸ Header & footer. Production build, fixture backend. */

test.describe.configure({ mode: "serial" });

const DEFAULTS = {
  navigation: [["about", "header"], ["work", "header"], ["services", "header"], ["insights", "header"], ["gallery", "header"],
    ["contact", "header"], ["experience", "footer"], ["initiatives", "footer"]].map(([key, location]) => ({ key, location, label: "" })),
  header_cta_enabled: false, header_cta_label: "Let's talk", header_cta_href: "/contact", availability_status: "hidden", availability_text: "",
  footer_tagline: "", footer_cta_enabled: false, footer_cta_title: "Let's build something meaningful together.", footer_cta_label: "Start a conversation",
  footer_cta_href: "/contact", footer_note: "", show_local_time: false, time_zone: "Africa/Lagos", show_back_to_top: true,
};

async function restoreDefaults(page: Page) {
  const current = await studioFetch<{ revision: number }>(page, "/api/studio/site-chrome?profile=1");
  await studioFetch(page, "/api/studio/site-chrome", "POST", { profile: 1, expected_revision: current.data?.revision ?? 0, ...DEFAULTS });
}

test("the header has the monogram, an icon search button that also opens with Ctrl+K, and the footer has Explore, Resources and Back to top", async ({ page }) => {
  await page.goto("/about");
  await expect(page.locator(".public-wordmark .public-monogram")).toHaveText("FA");
  const search = page.getByRole("button", { name: "Search", exact: true });
  await expect(search.locator("svg")).toHaveCount(1);
  await page.locator("body").press("Control+k");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  const footer = page.getByRole("navigation", { name: "Footer navigation" });
  await expect(footer.getByText("Explore", { exact: true })).toBeVisible();
  await expect(footer.getByText("Resources", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to top" })).toHaveAttribute("href", "#top");
});

test("Studio: rename a page, move one to More, add the header button, availability and the footer band; the public site follows", async ({ page }) => {
  await signIn(page);
  try {
    await page.goto("/admin/header-footer");
    await expect(page.getByRole("heading", { name: "Header & footer", level: 1 })).toBeVisible();
    const rows = page.getByRole("list", { name: "Menu items" }).getByRole("listitem");
    const work = rows.filter({ hasText: "/work" });
    await work.getByLabel("Name in the menu").fill("Portfolio");
    await rows.filter({ hasText: "/gallery" }).getByLabel("Show in").selectOption("more");
    await page.getByLabel("Show a button in the header").check();
    await page.getByLabel("Button text").first().fill("Hire me");
    await page.getByLabel("Availability").selectOption("available");
    await page.getByLabel("Show a call-to-action band above the footer").check();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Header and footer saved.", { exact: false })).toBeVisible();

    await page.goto("/about");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(nav.getByRole("link", { name: "Portfolio", exact: true })).toHaveAttribute("href", "/work");
    await expect(nav.getByRole("link", { name: "Gallery", exact: true })).toHaveCount(0);
    await nav.getByRole("button", { name: "More" }).click();
    await expect(nav.getByRole("link", { name: "Gallery", exact: true })).toBeVisible();
    await expect(page.locator("header").getByRole("link", { name: "Hire me" })).toBeVisible();
    await expect(page.locator("footer").getByText("Available for new projects")).toBeVisible();
    await expect(page.getByRole("region", { name: "Get in touch" })).toBeVisible();
    // The band is not shown on the page it points at.
    await page.goto("/contact");
    await expect(page.getByRole("region", { name: "Get in touch" })).toHaveCount(0);

    // An unsafe custom link is refused.
    await page.goto("/admin/header-footer");
    await page.getByRole("button", { name: "Add a link" }).click();
    const custom = page.getByRole("list", { name: "Menu items" }).getByRole("listitem").last();
    await custom.getByLabel("Name in the menu").fill("Bad");
    await custom.getByLabel("Link").fill("javascript:alert(1)");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Not saved. Fix the problems shown below.")).toBeVisible();
  } finally {
    await restoreDefaults(page);
  }
  await page.goto("/about");
  await expect(page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Work", exact: true })).toBeVisible();
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the menu sheet carries the social icons; the icon-only search button keeps its name", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Search", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Site menu" });
    await expect(sheet.getByRole("link", { name: "GitHub (opens in a new tab)" })).toBeVisible();
  });
});
