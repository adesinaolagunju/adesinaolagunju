import { expect, test, type Page } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/** Phase R10 part 2: Studio ▸ More content (stats, How I work, FAQ, awards, languages) and where each shows. */

test.describe.configure({ mode: "serial" });

type Row = { id: number; revision: number };
const LISTS = ["stats", "process-steps", "faqs", "awards", "languages"];

async function setFeatures(page: Page, values: Record<string, boolean>) {
  const current = await studioFetch<{ revision: number }>(page, "/api/studio/site-features?profile=1");
  await studioFetch(page, "/api/studio/site-features", "POST", { profile: 1, expected_revision: current.data?.revision ?? 0, values });
}

async function setStatsBlock(page: Page, enabled: boolean) {
  const layout = await studioFetch<{ revision: number; sections: { kind: string; enabled: boolean }[] }>(page, "/api/studio/home-layout?profile=1");
  const sections = layout.data!.sections.map((item) => item.kind === "stats" ? { ...item, enabled } : item);
  await studioFetch(page, "/api/studio/home-layout", "POST", { profile: 1, expected_revision: layout.data!.revision, sections });
}

async function resetAll(page: Page) {
  await setFeatures(page, { faq: false, awards: false, languages: false });
  await setStatsBlock(page, false);
  for (const list of LISTS) {
    const rows = await studioFetch<{ results: Row[] }>(page, `/api/studio/editorial-${list}`);
    for (const row of rows.data?.results ?? []) {
      await studioFetch(page, `/api/studio/editorial-${list}/${row.id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
    }
  }
}

async function add(page: Page, noun: string, fill: (dialog: ReturnType<Page["getByRole"]>) => Promise<void>) {
  await page.getByRole("button", { name: `Add ${/^[aeiou]/.test(noun) ? "an" : "a"} ${noun}` }).click();
  const dialog = page.getByRole("dialog");
  await fill(dialog);
  await dialog.getByRole("button", { name: `Add ${noun}` }).click();
  await expect(page.getByText("Added.")).toBeVisible();
  await expect(dialog).toHaveCount(0);
}

test("Stats: added and reordered in More content; shown in the home band once its block is on", async ({ page }) => {
  await signIn(page);
  try {
    await page.goto("/admin/more");
    await expect(page.getByRole("heading", { name: "More content", level: 1 })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Stats" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("The Stats band is off on your home page", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Add a stat" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Add stat" }).click();
    await expect(page.getByRole("dialog").getByText("This field is required.").first()).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await add(page, "stat", async (dialog) => {
      await dialog.getByRole("textbox", { name: "Number (required)", exact: true }).fill("120"); await dialog.getByLabel("After the number (optional)").fill("+");
      await dialog.getByLabel("What it counts").fill("students taught"); await dialog.getByLabel("Source (private, optional)").fill("Cohort registers");
    });
    await add(page, "stat", async (dialog) => { await dialog.getByRole("textbox", { name: "Number (required)", exact: true }).fill("5"); await dialog.getByLabel("What it counts").fill("products shipped"); });
    await page.getByRole("button", { name: "Move 5 products shipped up" }).click();
    await expect(page.getByRole("list", { name: "Stats, in order" }).getByRole("listitem").first()).toContainText("5 products shipped");

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 2, name: "In numbers" })).toHaveCount(0);
    await setStatsBlock(page, true);
    await page.goto("/");
    const band = page.locator(".home-stats");
    await expect(band.locator(".home-stat").first()).toContainText("products shipped5");
    await expect(band).toContainText("students taught120+");
    await expect(page.getByText("Cohort registers")).toHaveCount(0); // the source note is private
  } finally {
    await resetAll(page);
  }
});

test("How I work: the default steps until the owner publishes their own", async ({ page }) => {
  await signIn(page);
  try {
    await page.goto("/services");
    const steps = page.locator(".how-steps li");
    await expect(steps).toHaveText(["Enquiry", "Scoping call", "Proposal", "Build", "Handover"]);
    await page.goto("/admin/more?tab=steps");
    await expect(page.getByText("so Services shows the default steps", { exact: false })).toBeVisible();
    await add(page, "step", async (dialog) => {
      await dialog.getByLabel("Step").fill("Discovery call"); await dialog.getByLabel("Description (optional)").fill("Thirty minutes, free.");
    });
    await page.goto("/services");
    await expect(steps).toHaveCount(1);
    await expect(steps.first()).toContainText("Discovery call");
    await expect(steps.first()).toContainText("Thirty minutes, free.");
  } finally {
    await resetAll(page);
  }
});

test("FAQ: a contact question shows on Contact only, and only with the switch", async ({ page }) => {
  await signIn(page);
  try {
    await page.goto("/admin/more?tab=faq");
    await expect(page.getByText("FAQ is switched off", { exact: false })).toBeVisible();
    await add(page, "question", async (dialog) => {
      await dialog.getByLabel("Question").fill("Do you work with clients outside Nigeria?");
      await dialog.getByLabel("Answer").fill("Yes, remotely.\n\nI work in West African time.");
      await dialog.getByLabel("Which page").selectOption("contact");
    });
    await page.goto("/contact");
    await expect(page.getByText("Do you work with clients outside Nigeria?")).toHaveCount(0);
    await setFeatures(page, { faq: true });
    await page.goto("/contact");
    const question = page.getByText("Do you work with clients outside Nigeria?");
    await expect(page.getByRole("heading", { name: "Frequently asked questions" })).toBeVisible();
    await expect(page.getByText("I work in West African time.")).toBeHidden();
    await question.click();
    await expect(page.getByText("I work in West African time.")).toBeVisible();
    await page.goto("/services");
    await expect(page.getByText("Do you work with clients outside Nigeria?")).toHaveCount(0);
  } finally {
    await resetAll(page);
  }
});

test("Awards and languages: shown on Experience with their contents links once switched on", async ({ page }) => {
  await signIn(page);
  try {
    await page.goto("/admin/more?tab=awards");
    await page.getByRole("button", { name: "Add an award" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Award").fill("Outstanding educator");
    await dialog.getByLabel("Given by (optional)").fill("AiCE");
    await dialog.getByLabel("Year (optional)").fill("25");
    await dialog.getByRole("button", { name: "Add award" }).click();
    await expect(dialog.getByText("Enter a year such as 2025.")).toBeVisible();
    await dialog.getByLabel("Year (optional)").fill("2025");
    await dialog.getByRole("button", { name: "Add award" }).click();
    await expect(page.getByText("Added.")).toBeVisible();
    await page.getByRole("tab", { name: "Languages" }).click();
    await add(page, "language", async (form) => { await form.getByLabel("Language").fill("Yoruba"); await form.getByLabel("Level").selectOption("native"); });
    await add(page, "language", async (form) => { await form.getByLabel("Language").fill("English"); await form.getByLabel("Level").selectOption("fluent"); });

    await page.goto("/experience");
    await expect(page.getByRole("heading", { name: "Awards and honours" })).toHaveCount(0);
    await setFeatures(page, { awards: true, languages: true });
    await page.goto("/experience");
    await expect(page.getByRole("navigation", { name: "Contents" }).getByRole("link", { name: "Languages" })).toHaveAttribute("href", "#languages");
    await expect(page.locator("#awards")).toContainText("Outstanding educator");
    await expect(page.locator("#awards")).toContainText("AiCE, 2025");
    await expect(page.locator("#languages dt")).toHaveText(["Yoruba", "English"]);
    await expect(page.locator("#languages dd")).toHaveText(["Native", "Fluent"]);
  } finally {
    await resetAll(page);
  }
});
