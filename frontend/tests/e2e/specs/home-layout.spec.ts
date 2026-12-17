import { expect, test, type Page } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/** Phase R5: Studio ▸ Site ▸ Home page changes the public home page (order, titles, intros, new blocks). */

test.describe.configure({ mode: "serial" });

async function restoreLaunchLayout(page: Page) {
  const current = await studioFetch<{ revision: number; presets: { key: string; sections: unknown[] }[] }>(page, "/api/studio/home-layout?profile=1");
  const original = current.data?.presets.find((preset) => preset.key === "original");
  await studioFetch(page, "/api/studio/home-layout", "POST", { profile: 1, expected_revision: current.data?.revision ?? 0, sections: original?.sections ?? [] });
}

async function sectionHeadings(page: Page) {
  return (await page.locator("main h2").allTextContents()).map((text) => text.trim());
}

test("the default home page keeps the launch blocks in the launch order", async ({ page }) => {
  await page.goto("/");
  const headings = await sectionHeadings(page);
  expect(headings.indexOf("What guides the work")).toBeLessThan(headings.indexOf("Selected work"));
  expect(headings.indexOf("Selected work")).toBeLessThan(headings.indexOf("Latest insights"));
  expect(headings).not.toContain("How I can help");
  expect(headings).not.toContain("Certifications");
});

test("Studio: show services first with a new title and intro, show certifications, hide pillars", async ({ page }) => {
  await signIn(page);
  try {
    await page.goto("/admin/home-page");
    await expect(page.getByRole("heading", { name: "Home page", level: 1 })).toBeVisible();
    const blocks = page.getByRole("list", { name: "Home page blocks" });
    const services = blocks.getByRole("listitem").filter({ hasText: "Services" }).first();
    await services.getByRole("switch", { name: "Show services" }).check();
    // Move Services to the top (it starts as the 7th block).
    for (let step = 0; step < 6; step += 1) await page.getByRole("button", { name: "Move Services up" }).click();
    await services.getByLabel("Title").fill("Work with me");
    await services.getByLabel("Intro line (optional)").fill("Three ways I can help.");
    await blocks.getByRole("listitem").filter({ hasText: "Certifications" }).first().getByRole("switch", { name: "Show certifications" }).check();
    await blocks.getByRole("listitem").filter({ hasText: "Pillars" }).first().getByRole("switch", { name: "Show pillars" }).uncheck();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Home page saved.", { exact: false })).toBeVisible();

    await page.goto("/");
    const headings = await sectionHeadings(page);
    expect(headings[0]).toBe("Work with me");
    expect(headings).toContain("Certifications");
    expect(headings).not.toContain("What guides the work");
    await expect(page.getByText("Three ways I can help.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Fixture service" })).toHaveAttribute("href", "/services#service-fixture-service");
    await expect(page.getByText("Fixture issuer · 2024")).toBeVisible();
  } finally {
    await restoreLaunchLayout(page);
  }
  await page.goto("/");
  expect(await sectionHeadings(page)).toContain("What guides the work");
});
