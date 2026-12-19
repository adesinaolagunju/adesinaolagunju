import { expect, test } from "@playwright/test";

/**
 * Phase R7 part 1: the redesigned Experience and About pages. The fixture has two roles at "Fixture organisation"
 * (one current), a confidential role, a skill group with one featured and one unused skill, and a degree.
 */
test.describe("Experience (R7)", () => {
  test("roles at the same organisation are grouped under one heading, with dates, badges and skill chips", async ({ page }) => {
    await page.goto("/experience");
    const experience = page.locator("#experience");
    const group = experience.getByRole("listitem").filter({ has: page.getByRole("heading", { level: 3, name: "Fixture organisation" }) });
    await expect(group).toHaveCount(1);
    await expect(group.getByRole("heading", { level: 4 })).toHaveText(["Fixture lead", "Fixture engineer"]);
    await expect(group).toContainText("2 roles · 2020 – Present");
    const lead = page.locator("#experience-fixture-lead");
    await expect(lead).toContainText("Full-time");
    await expect(lead).toContainText("Current");
    await expect(lead).toContainText("2023 – Present");
    await expect(lead.getByRole("list", { name: "Skills used" }).getByRole("listitem")).toHaveText(["Fixture skill", "Second skill"]);
    // The confidential role keeps its redaction and gets no organisation heading.
    await expect(page.locator("#experience-confidential-role")).toContainText("Details withheld");
    await expect(experience.getByRole("heading", { level: 3, name: "Confidential role" })).toBeVisible();
  });

  test("skills show how many roles use them, and featured skills are marked", async ({ page }) => {
    await page.goto("/experience#skills");
    const skills = page.locator("#skills-fixture-group");
    await expect(skills.getByRole("listitem").filter({ hasText: "Fixture skill" })).toContainText("1 role");
    await expect(skills.getByRole("listitem").filter({ hasText: "Fixture skill" })).toContainText("(featured)");
    await expect(skills.getByRole("listitem").filter({ hasText: "Unused skill" })).not.toContainText("role");
  });

  test("the hero has Download, Print and Copy link; Copy link announces itself", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/experience");
    await expect(page.getByRole("link", { name: "Download résumé (PDF)" })).toHaveAttribute("href", "/resume.pdf");
    await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Link copied." })).toBeAttached();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/\/experience$/);
  });

  test("the contents bar sticks under the header and links to every section", async ({ page }) => {
    await page.goto("/experience");
    const contents = page.getByRole("navigation", { name: "Contents" });
    await expect(contents.getByRole("link")).toHaveText(["Experience", "Education", "Skills", "Credentials"]);
    await page.mouse.wheel(0, 1500);
    await expect.poll(async () => (await contents.boundingBox())?.y ?? -1).toBeGreaterThan(40);
    await expect.poll(async () => (await contents.boundingBox())?.y ?? 999).toBeLessThan(120);
  });

  test("printing hides the site frame, the actions and the filters, and shows the page address", async ({ page }) => {
    await page.emulateMedia({ media: "print" });
    await page.goto("/experience");
    for (const selector of [".public-header", ".public-footer", ".r7-contents", ".r7-actions", ".certificate-filters"]) {
      await expect(page.locator(selector).first(), selector).toBeHidden();
    }
    await expect(page.locator(".r7-print-url")).toContainText("/experience");
    await expect(page.getByRole("heading", { level: 4, name: "Fixture lead" })).toBeVisible();
  });
});

test.describe("About (R7)", () => {
  test("quick facts come from published data, chapters are numbered cards", async ({ page }) => {
    await page.goto("/about");
    const facts = page.getByRole("heading", { name: "At a glance" }).locator("..");
    await expect(facts).toContainText("NowFixture lead, Fixture organisation");
    await expect(facts).toContainText("StudiedFixture degree, Fixture university");
    await expect(page.locator("#story")).toContainText("Chapter 1");
    await expect(page.getByRole("heading", { level: 3, name: "Fixture chapter" })).toHaveAttribute("id", "chapter-origins");
  });

  test("on a phone the contents are one sticky row of links", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/about");
    const contents = page.getByRole("navigation", { name: "Contents" }).filter({ visible: true });
    await expect(contents).toHaveCount(1);
    await expect(contents.getByRole("link", { name: "Timeline" })).toHaveAttribute("href", "#timeline");
    await contents.getByRole("link", { name: "Timeline" }).click();
    await expect(page).toHaveURL(/#timeline$/);
    await expect(contents).toBeInViewport();
  });
});
