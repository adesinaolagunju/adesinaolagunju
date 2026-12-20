import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Phase R11 part 3: the first-run setup wizard, and the "?" help in the Studio top bar. */
const fixture = "http://127.0.0.1:14201";
const TOKEN = "fixture-setup-token-0123456789abcdefghij";

test.beforeEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });
test.afterEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.filter((item) => item.impact === "serious" || item.impact === "critical").map((item) => `${item.id}: ${item.nodes.map((node) => node.target.join(" ")).join(", ")}`);
}

test("setup is closed once the site has an owner, and the sign-in page does not offer it", async ({ page, request }) => {
  await page.goto("/admin/setup");
  await expect(page.getByRole("heading", { name: "Setup is finished" })).toBeVisible();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Administrator sign in" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Set up your site" })).toHaveCount(0);
  // Cross-site requests are refused before anything reaches the backend.
  const forged = await request.post("/api/setup/check", { data: { token: TOKEN }, headers: { Origin: "https://evil.example" } });
  expect(forged.status()).toBe(403);
});

test("a new owner sets up the site in the wizard and lands in the Studio signed in", async ({ page, request }) => {
  test.setTimeout(90_000);
  await request.post(`${fixture}/__fixture/setup`, { data: { state: "open" } });
  await page.goto("/admin");
  await page.getByRole("link", { name: "Set up your site" }).click();
  await expect(page).toHaveURL(/\/admin\/setup$/);

  await page.getByLabel(/Setup token/).fill("wrong");
  await page.getByRole("button", { name: "Check token" }).click();
  await expect(page.getByText("That setup token is not right. Copy it again from your backend settings.")).toBeVisible();
  await page.getByLabel(/Setup token/).fill(TOKEN);
  await page.getByRole("button", { name: "Check token" }).click();

  await expect(page.getByRole("heading", { name: "System check" })).toBeFocused();
  await expect(page.getByText("Email (Resend): not set up")).toBeVisible();
  expect(await serious(page)).toEqual([]);
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByLabel(/^Username/).fill("fixture-admin");
  await page.getByLabel(/^Email/).fill("owner@example.com");
  await page.getByLabel(/^Password/).fill("password");
  await page.getByLabel(/^Confirm password/).fill("password");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel(/^Your name/).fill("Fixture author");
  await page.getByLabel(/^Headline/).fill("Engineer and teacher");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("checkbox", { name: "Win clients" }).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio", { name: /Ocean/ }).check();
  expect(await serious(page)).toEqual([]);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Add a social profile" }).click();
  await page.getByLabel("Link 1 platform").selectOption("github");
  await page.getByLabel("Link 1 address").fill("https://example.com/me");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("radio", { name: /Go live now/ }).check();
  await page.getByRole("button", { name: "Finish setup" }).click();

  // The backend refused two answers: the wizard goes back to the first one and keeps everything else.
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
  await expect(page.getByText("This password is too common.")).toBeVisible();
  await page.getByLabel(/^Password/).fill("fixture-passphrase");
  await page.getByLabel(/^Confirm password/).fill("fixture-passphrase");
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Link 1: Enter a GitHub address (github.com).")).toBeVisible();
  await page.getByLabel("Link 1 address").fill("https://github.com/fixture");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("radio", { name: /Go live now/ })).toBeChecked();
  await page.getByRole("button", { name: "Finish setup" }).click();

  await expect(page.getByRole("heading", { name: "Your site is set up" })).toBeVisible();
  await expect(page.getByText(/Your site is live/)).toBeVisible();
  const state = await (await request.get(`${fixture}/__e2e/state`)).json();
  expect(state.setup.state).toBe("closed");
  expect(state.setup.completed).toMatchObject({ username: "fixture-admin", display_name: "Fixture author", purposes: ["clients"], theme: "ocean",
                                                social: [{ platform: "github", url: "https://github.com/fixture" }], go_live: true });
  expect(JSON.stringify(state.setup.completed)).not.toContain("fixture-passphrase");
  await page.getByRole("link", { name: "Open the Studio" }).click();
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  await expect(page.getByRole("button", { name: "Account menu for fixture-admin" })).toBeVisible();

  await page.goto("/admin/setup");
  await expect(page.getByRole("heading", { name: "Setup is finished" })).toBeVisible();
});

test("the wizard fits a phone screen", async ({ page, request }) => {
  await request.post(`${fixture}/__fixture/setup`, { data: { state: "open" } });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/admin/setup");
  await page.getByLabel(/Setup token/).fill(TOKEN);
  await page.getByRole("button", { name: "Check token" }).click();
  await expect(page.getByRole("heading", { name: "System check" })).toBeVisible();
  for (let i = 0; i < 5; i++) {
    if (i === 1) { await page.getByLabel(/^Username/).fill("a"); await page.getByLabel(/^Email/).fill("a@b.co"); await page.getByLabel(/^Password/).fill("12345678"); await page.getByLabel(/^Confirm password/).fill("12345678"); }
    if (i === 2) await page.getByLabel(/^Your name/).fill("A");
    await page.getByRole("button", { name: "Continue" }).click();
  }
  await page.getByRole("button", { name: "Add a social profile" }).click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the ? beside the screen title explains the screen and where it appears", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await page.goto("/admin/work");
  await page.getByRole("button", { name: "Help: Work" }).click();
  const help = page.getByRole("dialog", { name: "Help: Work" });
  await expect(help.getByText(/Case studies of projects/)).toBeVisible();
  await expect(help.getByRole("link", { name: /Work page/ })).toHaveAttribute("href", "/work");
  expect(await serious(page)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await page.goto("/admin/settings");
  await page.getByRole("button", { name: "Help: Settings" }).click();
  await expect(page.getByRole("dialog", { name: "Help: Settings" }).getByText("Only in the Studio. Visitors never see this screen.")).toBeVisible();
});
