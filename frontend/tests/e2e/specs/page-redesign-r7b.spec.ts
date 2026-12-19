import { expect, test } from "@playwright/test";

/**
 * Phase R7 part 2: Work, the case study and Services. The fixture has one project ("Platform", Django) with two
 * screenshots and a metric, and one service with two deliverables.
 */
test.describe("Work (R7)", () => {
  test("one row of category chips, a technology menu and a grid/list switch", async ({ page }) => {
    await page.goto("/work");
    const filters = page.getByRole("group", { name: "Filter case studies" });
    const categories = filters.getByRole("list", { name: "Category" });
    await expect(categories.getByRole("button")).toHaveText(["All", "Platform"]);
    await expect(categories.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    await categories.getByRole("button", { name: "Platform" }).click();
    await expect(categories.getByRole("button", { name: "Platform" })).toHaveAttribute("aria-pressed", "true");
    await expect(filters.getByRole("status")).toHaveText("1 case study");
    await filters.getByRole("button", { name: "Clear filters" }).click();
    await filters.getByLabel("Technology").selectOption({ label: "Django" });
    await expect(page.getByRole("heading", { level: 2, name: "Fixture project" })).toBeVisible();
    await filters.getByRole("button", { name: "List view" }).click();
    await expect(filters.getByRole("button", { name: "List view" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("link", { name: "Read the case study about Fixture project" })).toHaveAttribute("href", "/work/fixture-project");
  });

  test("cards show the project in a frame and the whole card opens the case study", async ({ page }) => {
    await page.goto("/work");
    const card = page.locator("#project-fixture-project");
    await expect(card.locator(".ui-device[data-kind='browser']")).toBeVisible();
    await expect(card.getByRole("img", { name: "No published screenshot" })).toBeVisible();
    await card.getByRole("link", { name: "Fixture project" }).click();
    await expect(page).toHaveURL(/\/work\/fixture-project$/);
  });
});

test.describe("Case study (R7)", () => {
  test("facts bar, contents, results and the repository button", async ({ page }) => {
    await page.goto("/work/fixture-project");
    const facts = page.getByRole("region", { name: "Project facts" });
    await expect(facts.locator("dt")).toHaveText(["Role", "Type", "Timeline"]);
    await expect(facts.locator("dd")).toHaveText(["Engineer", "Independent", "2024"]);
    const contents = page.getByRole("navigation", { name: "On this page" });
    await expect(contents.getByRole("link")).toHaveText(["Problem", "Solution", "Architecture", "How it was built", "Outcomes", "Lessons", "Results", "Gallery", "Tech stack"]);
    await expect(contents.getByRole("link", { name: "Results" })).toHaveAttribute("href", "#results");
    await expect(page.locator("#results")).toContainText("120 ms");
    await expect(page.locator("#results")).toContainText("Evidence: Fixture evidence.");
    await expect(page.getByRole("link", { name: /Repository/ }).first()).toHaveAttribute("href", "https://example.test/repository");
  });

  test("screenshots open in the lightbox with a counter, arrows and focus return", async ({ page }) => {
    await page.goto("/work/fixture-project");
    const gallery = page.getByRole("region", { name: "Fixture project screenshots" });
    const first = gallery.getByRole("button", { name: "Enlarge screenshot 1" });
    await first.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("1 of 2");
    await expect(dialog).toContainText("First screen");
    await page.keyboard.press("ArrowRight");
    await expect(dialog).toContainText("2 of 2");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(first).toBeFocused();
  });

  test("the closing band offers a conversation and the way back", async ({ page }) => {
    await page.goto("/work/fixture-project");
    const band = page.locator("#case-study-cta");
    await expect(band.getByRole("heading", { level: 2 })).toHaveText("Need something similar? Let’s talk.");
    await expect(band.getByRole("link", { name: "Let's talk" })).toHaveAttribute("href", "/contact?type=web_project");
    await expect(band.getByRole("link", { name: "Back to all case studies" })).toHaveAttribute("href", "/work");
  });
});

test.describe("Services (R7)", () => {
  test("service cards list deliverables as a checklist and start an enquiry of the right type", async ({ page }) => {
    await page.goto("/services");
    const card = page.locator("#service-fixture-service");
    await expect(card.getByRole("heading", { level: 2, name: "Fixture service" })).toBeVisible();
    await expect(card.getByRole("region", { name: "Deliverables" }).getByRole("listitem")).toHaveText(["Fixture design", "Fixture build"]);
    await expect(card.getByRole("link", { name: "Discuss your project for Fixture service" })).toHaveAttribute("href", "/contact?type=mobile_app");
    await expect(page.locator(".how-steps li")).toHaveCount(5);
  });
});
