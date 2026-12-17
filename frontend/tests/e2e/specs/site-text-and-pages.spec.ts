import { expect, test, type Page } from "@playwright/test";
import { expectHiddenPage, signIn, studioFetch } from "../helpers/studio";

/** Phase R6: Studio ▸ Site ▸ Site text and Pages change the public site. */

test.describe.configure({ mode: "serial" });

async function resetText(page: Page) {
  const current = await studioFetch<{ revision: number }>(page, "/api/studio/site-text?profile=1");
  await studioFetch(page, "/api/studio/site-text", "POST", { profile: 1, expected_revision: current.data?.revision ?? 0, values: {} });
}

async function hideNow(page: Page) {
  const current = await studioFetch<{ pages: { kind: string; revision: number; title: string; body: unknown }[] }>(page, "/api/studio/site-pages?profile=1");
  const now = current.data?.pages.find((item) => item.kind === "now");
  if (!now || now.revision === 0) return;
  await studioFetch(page, "/api/studio/site-pages", "POST", { profile: 1, kind: "now", expected_revision: now.revision, enabled: false,
    title: now.title, intro: "", body: now.body, meta_description: "" });
}

test("Site text: change a page title and a hero button; an unsafe link is refused", async ({ page }) => {
  await signIn(page);
  try {
    await page.goto("/admin/site-text");
    await expect(page.getByRole("heading", { name: "Site text", level: 1 })).toBeVisible();
    await page.getByLabel("work.title").fill("Things I built");
    await page.getByLabel("home.hero.primary_label").fill("See my products");
    await page.getByLabel("home.hero.primary_href").fill("javascript:alert(1)");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Not saved. Fix the fields marked below.")).toBeVisible();
    await page.getByLabel("home.hero.primary_href").fill("/insights");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Site text saved.", { exact: false })).toBeVisible();

    await page.goto("/work");
    await expect(page.getByRole("heading", { level: 1, name: "Things I built" })).toBeVisible();
    await expect(page.getByText("Engineering portfolio")).toBeVisible(); // untouched keys keep the default
    await page.goto("/");
    await expect(page.getByRole("link", { name: "See my products" })).toHaveAttribute("href", "/insights");
  } finally {
    await resetText(page);
  }
  await page.goto("/work");
  await expect(page.getByRole("heading", { level: 1, name: "Selected case studies" })).toBeVisible();
});

test("Pages: Now is not found until switched on, then shows its text and joins the footer menu", async ({ page }) => {
  await expectHiddenPage(page, "/now");
  await signIn(page);
  try {
    await page.goto("/admin/pages");
    await expect(page.getByRole("tab", { name: "Now" })).toHaveAttribute("aria-selected", "true");
    await page.getByRole("switch", { name: "Show this page on the site" }).check();
    await page.locator(".ProseMirror").first().click();
    await page.keyboard.type("Teaching the second cohort this month.");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Now saved. It is on your site.")).toBeVisible();

    await page.goto("/now");
    await expect(page.getByRole("heading", { level: 1, name: "Now" })).toBeVisible();
    await expect(page.getByText("Teaching the second cohort this month.")).toBeVisible();
    await expect(page.getByText(/^Last updated/)).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Footer navigation" }).getByRole("link", { name: "Now", exact: true })).toHaveAttribute("href", "/now");
  } finally {
    await hideNow(page);
  }
  await expectHiddenPage(page, "/now", "Teaching the second cohort this month.");
});
