import { expect, test } from "@playwright/test";

/** Phase 7a shell, About and Contact: skip link, the mobile menu sheet, the About contents and the contact states. */

test("the skip link is the first focusable element and moves focus to the main content", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
});

test.describe("mobile menu sheet", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("opens, moves focus in, traps Tab, closes on Escape and returns focus to Menu", async ({ page }) => {
    await page.goto("/");
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    await menu.click();
    const dialog = page.getByRole("dialog", { name: "Site menu" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("link").first()).toBeFocused();

    for (let index = 0; index < 30; index += 1) await page.keyboard.press("Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest("#public-menu-sheet")))).toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(menu).toBeFocused();
  });

  test("closes when a link is chosen and goes to that page", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await page.getByRole("dialog", { name: "Site menu" }).getByRole("link", { name: "About", exact: true }).click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(page.getByRole("dialog", { name: "Site menu" })).toHaveCount(0);
  });

});

test("every About contents link points at a section on the page", async ({ page }) => {
  await page.goto("/about");
  const hrefs = await page.locator('nav[aria-label="Contents"] a').evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
  expect(hrefs.length).toBeGreaterThan(1);
  for (const href of hrefs) {
    const id = href.replace("#", "");
    await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
  }
});

test("a contact message shows a success line that names the reply address", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Name").fill("Ada Reader");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Subject").fill("Hello there");
  await page.getByLabel("Message", { exact: true }).fill("A short message for the fixture.");
  await page.getByRole("checkbox", { name: /consent/i }).check();
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Message sent. I'll reply to ada@example.com soon.")).toBeVisible();
});

test("a failed contact message shows an error next to the form", async ({ page }) => {
  await page.route("**/api/contact", (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Your message could not be sent. Please try again." }) }));
  await page.goto("/contact");
  await page.getByLabel("Name").fill("Ada Reader");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Subject").fill("Hello there");
  await page.getByLabel("Message", { exact: true }).fill("A short message for the fixture.");
  await page.getByRole("checkbox", { name: /consent/i }).check();
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Your message could not be sent." })).toBeVisible();
});

test("the search dialog opens on the Search button, closes on Escape and returns focus to the button", async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("button", { name: "Search", exact: true }).first();
  await search.click();
  const dialog = page.getByRole("dialog", { name: "Search the site" });
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel("Search terms")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(search).toBeFocused();
});
