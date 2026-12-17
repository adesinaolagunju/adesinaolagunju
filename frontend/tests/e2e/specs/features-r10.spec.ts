import { expect, test, type Page } from "@playwright/test";
import { expectHiddenPage, signIn, studioFetch } from "../helpers/studio";

/** Phase R10 (part 1): Features switches, testimonials, service prices and the /links page. Production build, fixture backend. */

test.describe.configure({ mode: "serial" });

type Row = { id: number; revision: number };

async function setFeatures(page: Page, values: Record<string, boolean>) {
  const current = await studioFetch<{ revision: number }>(page, "/api/studio/site-features?profile=1");
  await studioFetch(page, "/api/studio/site-features", "POST", { profile: 1, expected_revision: current.data?.revision ?? 0, values });
}

async function deleteAll(page: Page, resource: "editorial-testimonials" | "editorial-links") {
  const rows = await studioFetch<{ results: Row[] }>(page, `/api/studio/${resource}`);
  for (const row of rows.data?.results ?? []) {
    await studioFetch(page, `/api/studio/${resource}/${row.id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
  }
}

async function resetAll(page: Page) {
  await setFeatures(page, { testimonials: false, service_pricing: false, links_page: false });
  await deleteAll(page, "editorial-testimonials");
  await deleteAll(page, "editorial-links");
  const services = await studioFetch<{ results: (Row & { price_mode?: string })[] }>(page, "/api/studio/editorial-services");
  const service = services.data?.results.find((row) => row.id === 1);
  if (service && service.price_mode && service.price_mode !== "hidden") {
    await studioFetch(page, "/api/studio/editorial-services/1", "PATCH", { expected_revision: service.revision, price_mode: "hidden" });
  }
}

test("Features: everything starts off; the switches save", async ({ page }) => {
  await expectHiddenPage(page, "/links");
  await signIn(page);
  try {
    await page.goto("/admin/features");
    await expect(page.getByRole("heading", { name: "Features", level: 1 })).toBeVisible();
    for (const name of ["Testimonials", "Service prices", "Links page"]) await expect(page.getByRole("switch", { name })).not.toBeChecked();
    await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
    await page.getByRole("switch", { name: "Links page" }).check();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Features saved.", { exact: false })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("switch", { name: "Links page" })).toBeChecked();
  } finally {
    await resetAll(page);
  }
});

test("Testimonials: permission is required to publish; shown under the service, on the case study and on the home page", async ({ page }) => {
  await signIn(page);
  try {
    await page.goto("/admin/testimonials");
    await expect(page.getByText("Testimonials is switched off", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "New testimonial" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Quote").fill("Ade shipped our platform in six weeks and taught the team along the way.");
    await dialog.getByLabel("Name").fill("Ada Obi");
    await dialog.getByLabel("Role (optional)").fill("CTO");
    await dialog.getByLabel("Company or school (optional)").fill("Acme");
    await dialog.getByLabel("About a case study (optional)").selectOption({ label: "Fixture project" });
    await dialog.getByLabel("About a service (optional)").selectOption({ label: "Fixture service" });
    await dialog.getByRole("button", { name: "Publish" }).click();
    await expect(dialog.getByText("Confirm you have permission to publish this testimonial.")).toBeVisible();
    await dialog.getByRole("switch", { name: "I have their permission to publish this" }).check();
    await dialog.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByText("Testimonial published.")).toBeVisible();

    // Published but switched off: not on the site.
    await page.goto("/services");
    await expect(page.getByText("Ade shipped our platform", { exact: false })).toHaveCount(0);

    await setFeatures(page, { testimonials: true });
    await page.goto("/services");
    const service = page.locator("#service-fixture-service");
    await expect(service.getByRole("heading", { name: "What clients say" })).toBeVisible();
    await expect(service.getByRole("figure")).toContainText("Ade shipped our platform in six weeks");
    await expect(service.getByText("CTO, Acme")).toBeVisible();
    await page.goto("/work/fixture-project");
    await expect(page.getByRole("heading", { name: "What people said" })).toBeVisible();
    await expect(page.getByRole("figure").filter({ hasText: "Ada Obi" })).toBeVisible();

    // The home block is off by default; switched on, it shows the quote.
    const layout = await studioFetch<{ revision: number; sections: { kind: string; enabled: boolean }[] }>(page, "/api/studio/home-layout?profile=1");
    const sections = layout.data!.sections.map((item) => item.kind === "testimonials" ? { ...item, enabled: true } : item);
    await studioFetch(page, "/api/studio/home-layout", "POST", { profile: 1, expected_revision: layout.data!.revision, sections });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 2, name: "What people say" })).toBeVisible();
    const restored = await studioFetch<{ revision: number }>(page, "/api/studio/home-layout?profile=1");
    await studioFetch(page, "/api/studio/home-layout", "POST", { profile: 1, expected_revision: restored.data!.revision, sections: layout.data!.sections });
  } finally {
    await resetAll(page);
  }
});

test("Service prices: set in the service editor with a preview; shown only when switched on", async ({ page }) => {
  await signIn(page);
  try {
    await page.goto("/admin/services?service=1");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Prices are switched off", { exact: false })).toBeVisible();
    await dialog.getByLabel("Show a price").selectOption("from");
    await dialog.getByLabel("Starting price in naira (₦)").fill("500,000");
    await dialog.getByLabel("Starting price in dollars ($)").fill("350");
    await expect(dialog.getByText("From ₦500,000 / $350 per project")).toBeVisible();
    await dialog.getByRole("button", { name: "Update", exact: true }).click();
    await expect(page.getByText("Service saved.")).toBeVisible();

    await page.goto("/services");
    await expect(page.getByText("From ₦500,000", { exact: false })).toHaveCount(0);
    await setFeatures(page, { service_pricing: true });
    await page.goto("/services");
    const price = page.locator("#service-fixture-service .service-price");
    await expect(price).toContainText("From ₦500,000 / $350");
    await expect(price).toContainText("per project");
  } finally {
    await resetAll(page);
  }
});

test("Links page: add, reorder and highlight buttons; an unsafe address is refused; /links shows them in order", async ({ page }) => {
  await signIn(page);
  try {
    await page.goto("/admin/links");
    await expect(page.getByRole("heading", { name: "Links page", level: 1 })).toBeVisible();
    for (const [title, url] of [["Read my essays", "/insights"], ["Book a call", "https://cal.com/fixture"]]) {
      await page.getByRole("button", { name: "Add a link" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Button text").fill(title);
      await dialog.getByLabel("Address").fill(url === "/insights" ? "javascript:alert(1)" : url);
      if (url === "/insights") {
        await dialog.getByRole("button", { name: "Add link" }).click();
        await expect(dialog.getByText("Use a path on this site (/…)", { exact: false })).toBeVisible();
        await dialog.getByLabel("Address").fill(url);
      } else {
        await dialog.getByRole("switch", { name: "Highlight this button" }).check();
      }
      await dialog.getByRole("button", { name: "Add link" }).click();
      await expect(page.getByText("Link added.")).toBeVisible();
    }
    const list = page.getByRole("list", { name: "Links, in order" });
    await expect(list.getByRole("listitem")).toHaveCount(2);
    await page.getByRole("button", { name: "Move Book a call up" }).click();
    await expect(list.getByRole("listitem").first()).toContainText("Book a call");

    await setFeatures(page, { links_page: true });
    await page.goto("/links");
    await expect(page.getByRole("heading", { level: 1, name: "Fixture author" })).toBeVisible();
    const buttons = page.getByRole("list", { name: "Links", exact: true }).getByRole("link");
    await expect(buttons).toHaveCount(2);
    await expect(buttons.first()).toHaveAttribute("href", "https://cal.com/fixture");
    await expect(buttons.first()).toHaveClass(/is-highlight/);
    await expect(buttons.nth(1)).toHaveAttribute("href", "/insights");
  } finally {
    await resetAll(page);
  }
  await expectHiddenPage(page, "/links", "Book a call");
});
