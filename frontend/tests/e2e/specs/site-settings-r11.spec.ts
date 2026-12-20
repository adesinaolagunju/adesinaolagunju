import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Phase R11 part 2: Settings › Site (address, profiles, email). The e2e build sets SITE_PROFILE_SLUG=fixture. */
const fixture = "http://127.0.0.1:14201";

test.beforeEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });
test.afterEach(async ({ request }) => { await request.post(`${fixture}/__fixture/reset`); });

async function serious(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return results.violations.filter((item) => item.impact === "serious" || item.impact === "critical").map((item) => `${item.id}: ${item.nodes.map((node) => node.target.join(" ")).join(", ")}`);
}

test("the primary profile is marked, the hosting setting is explained, and an old profile is deleted after typing its name", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/settings?tab=site");
  const profiles = page.getByRole("region", { name: "Profiles" });
  await expect(profiles.locator(".site-profile").first()).toContainText("Fixture author");
  await expect(profiles.locator(".site-profile").first()).toContainText("Primary");
  await expect(profiles.getByText(/Your hosting settings also name this profile \(SITE_PROFILE_SLUG = “fixture”\)/)).toBeVisible();
  await expect(profiles.getByText("3 articles · 1 profile section")).toBeVisible();

  await profiles.getByRole("button", { name: "Delete Debug profile" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete Debug profile?" });
  await expect(dialog.getByRole("button", { name: "Delete profile" })).toBeDisabled();
  await dialog.getByLabel("Type “debug-1” to confirm").fill("debug-1");
  await dialog.getByRole("button", { name: "Delete profile" }).click();
  await expect(page.getByText("Debug profile was deleted, with 4 items.")).toBeVisible();
  await expect(profiles.locator(".site-profile")).toHaveCount(1);
  await expect(profiles.getByText("There are no other profiles.")).toBeVisible();
});

test("the address is shown read only and new messages can go to another address", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/settings?tab=site");
  const address = page.getByRole("region", { name: "Address" });
  await expect(address.getByText(/set where your site is hosted/)).toBeVisible();
  const email = page.getByRole("region", { name: "New messages" });
  await expect(email.getByText("Email sending is set up (sent from site@example.com).")).toBeVisible();
  await expect(email.getByText("New messages are emailed to o•••@example.com (from your hosting settings).")).toBeVisible();
  await email.getByLabel(/^Send new messages to/).fill("inbox@example.org");
  await email.getByRole("button", { name: "Save address" }).click();
  await expect(email.getByText("New messages are emailed to inbox@example.org.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("region", { name: "New messages" }).getByLabel(/^Send new messages to/)).toHaveValue("inbox@example.org");
});

test("the public site still shows the fixture profile", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("body")).toContainText("Fixture author");
});

test("Settings › Site passes axe in light and dark mode", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  for (const mode of ["light", "dark"]) {
    await page.evaluate((value) => window.localStorage.setItem("studio:mode", value), mode);
    await page.goto("/admin/settings?tab=site");
    await expect(page.getByRole("region", { name: "Profiles" })).toBeVisible();
    expect(await serious(page), `site settings in ${mode}`).toEqual([]);
  }
  await page.evaluate(() => window.localStorage.removeItem("studio:mode"));
});
