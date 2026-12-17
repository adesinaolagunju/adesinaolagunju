import { expect, test, type Page } from "@playwright/test";
import { signIn } from "../helpers/studio";

/** Phases R1 (Appearance) and R2 (social icons). Production build against the fixture backend. */

async function siteToken(page: Page, name: string) {
  return page.evaluate((property) => getComputedStyle(document.querySelector(".site-theme")!).getPropertyValue(property).trim(), name);
}

test.describe.configure({ mode: "serial" });

test("the footer shows social channels as icon buttons with accessible names, not text links", async ({ page }) => {
  await page.goto("/about");
  const footer = page.locator("footer");
  const github = footer.getByRole("link", { name: "GitHub (opens in a new tab)" });
  await expect(github).toBeVisible();
  await expect(github).toHaveAttribute("href", "https://github.com/fixture");
  await expect(github.locator("svg")).toHaveCount(1);
  await expect(footer.getByText("GitHub", { exact: true })).toBeHidden();
  // The contact page shows the same link as a card with its address.
  await page.goto("/contact");
  await expect(page.getByRole("list", { name: "Ways to connect" }).getByText("github.com/fixture")).toBeVisible();
});

test("dark mode: the visitor toggle switches, is remembered after a reload, and switches back", async ({ page }) => {
  await page.goto("/about");
  expect(await siteToken(page, "--color-bg")).toBe("#FAFAF7");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  expect(await siteToken(page, "--color-bg")).toBe("#0E1628");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", "dark");
  expect(await siteToken(page, "--color-bg")).toBe("#FAFAF7");
});

test("Appearance: choosing a preset changes nothing until it is published; publishing restyles the public site", async ({ page }) => {
  await page.goto("/about");
  expect(await siteToken(page, "--color-primary")).toBe("#14213D");
  await signIn(page);
  await page.goto("/admin/appearance");
  await expect(page.getByRole("heading", { name: "Appearance", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: /Ocean/ }).click();
  await expect(page.getByText("Unpublished changes")).toBeVisible();
  // The live preview uses the candidate colours.
  await expect.poll(() => page.locator(".theme-preview").evaluate((element) =>
    getComputedStyle(element).getPropertyValue("--color-primary").trim())).toBe("#0B3954");
  // Not published yet: the public site is unchanged.
  const visitor = await page.context().newPage();
  await visitor.goto("/about");
  expect(await siteToken(visitor, "--color-primary")).toBe("#14213D");
  try {
    await page.getByRole("button", { name: "Publish theme" }).click();
    await expect(page.getByText("Theme published.", { exact: false })).toBeVisible();
    await visitor.reload();
    expect(await siteToken(visitor, "--color-primary")).toBe("#0B3954");
    // The browser resolves var(--font-sora) to the family next/font registered.
    expect(await siteToken(visitor, "--font-heading-face")).toContain("Sora");
  } finally {
    // Restore Original so the other specs see the launch look.
    await page.getByRole("button", { name: /Original/ }).click();
    await page.getByRole("button", { name: "Publish theme" }).click();
    await expect(page.getByText("Unpublished changes")).toBeHidden();
  }
  await visitor.reload();
  expect(await siteToken(visitor, "--color-primary")).toBe("#14213D");
  await visitor.close();
});

test("Studio: add a social profile from the platform picker with a username, then remove it", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/profile#social");
  await page.getByRole("button", { name: "Add a profile" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Search platforms").fill("link");
  await dialog.getByRole("button", { name: "LinkedIn" }).click();
  await dialog.getByLabel("Username or address").fill("@fixture-person");
  await dialog.getByRole("button", { name: "Add profile" }).click();
  const list = page.getByRole("list", { name: "Your social profiles" });
  await expect(list.getByRole("link", { name: "https://www.linkedin.com/in/fixture-person/" })).toBeVisible();
  await expect(page.getByRole("list", { name: "Footer preview icons" }).getByRole("link", { name: "LinkedIn (opens in a new tab)" })).toBeVisible();
  // A wrong address for the platform is refused with a clear message.
  await page.getByRole("button", { name: "Add a profile" }).click();
  await dialog.getByLabel("Search platforms").fill("git");
  await dialog.getByRole("button", { name: "GitHub" }).click();
  await dialog.getByLabel("Username or address").fill("https://www.linkedin.com/in/someone/");
  await dialog.getByRole("button", { name: "Add profile" }).click();
  await expect(dialog.getByText("This is not a GitHub address.")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await list.getByRole("button", { name: "Remove LinkedIn" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove link" }).click();
  await expect(list.getByRole("link", { name: "https://www.linkedin.com/in/fixture-person/" })).toBeHidden();
});
