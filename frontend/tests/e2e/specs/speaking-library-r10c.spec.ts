import { expect, test, type Page } from "@playwright/test";
import { expectHiddenPage, expectSpeakingRedirect, signIn, studioFetch } from "../helpers/studio";

/** Phase R10 part 3: Studio ▸ Content ▸ Speaking and ▸ Library, and the /speaking and /library pages. */

test.describe.configure({ mode: "serial" });

type Row = { id: number; revision: number };

async function setFeatures(page: Page, values: Record<string, boolean>) {
  const current = await studioFetch<{ revision: number }>(page, "/api/studio/site-features?profile=1");
  await studioFetch(page, "/api/studio/site-features", "POST", { profile: 1, expected_revision: current.data?.revision ?? 0, values });
}

async function resetAll(page: Page) {
  await setFeatures(page, { speaking_page: false, library: false });
  for (const resource of ["editorial-speaking-topics", "editorial-books", "editorial-quotes", "professional-speaking"]) {
    const rows = await studioFetch<{ results: Row[] }>(page, `/api/studio/${resource}`);
    for (const row of rows.data?.results ?? []) {
      await studioFetch(page, `/api/studio/${resource}/${row.id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
    }
  }
}

test("Speaking: topics with formats and past talks; leads to Initiatives until switched on, then in the footer menu", async ({ page, browser }) => {
  await expectSpeakingRedirect(browser);
  await signIn(page);
  try {
    await page.goto("/admin/speaking");
    await expect(page.getByRole("heading", { name: "Speaking", level: 1 })).toBeVisible();
    await expect(page.getByText("The speaking page is switched off", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "Add a topic" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Topic").fill("Teaching code to complete beginners");
    await dialog.getByLabel("Summary (optional)").fill("What works in the first ten weeks.");
    await dialog.getByRole("checkbox", { name: "Workshop" }).check();
    await dialog.getByRole("checkbox", { name: "Keynote" }).check();
    await dialog.getByLabel("Length (optional)").fill("45 minutes");
    await dialog.getByRole("button", { name: "Add topic" }).click();
    await expect(page.getByText("Added.")).toBeVisible();
    await expect(page.getByRole("list", { name: "Topics, in order" })).toContainText("Keynote, Workshop · 45 minutes");
    const talk = await studioFetch(page, "/api/studio/professional-speaking", "POST", { profile: 1, title: "AiCE demo day", slug: "aice-demo-day",
      description: "Opening talk.", start_date: "2025-03-14", location: "Lagos", status: "published", publish_at: "2020-01-01T00:00:00Z" });
    expect(talk.status).toBe(201);

    await setFeatures(page, { speaking_page: true });
    await page.goto("/speaking");
    await expect(page.getByRole("heading", { level: 1, name: "Speaking" })).toBeVisible();
    const topic = page.locator(".topic-card").first();
    await expect(topic).toContainText("Teaching code to complete beginners");
    await expect(topic.getByRole("list", { name: "Formats" }).getByRole("listitem")).toHaveText(["Keynote", "Workshop"]);
    await expect(page.locator(".talk")).toContainText("March 2025");
    await expect(page.locator(".talk")).toContainText("AiCE demo day");
    await expect(page.getByRole("link", { name: "Invite me to speak" }).first()).toHaveAttribute("href", "/contact?type=teaching_speaking");
    await expect(page.getByRole("navigation", { name: "Footer navigation" }).getByRole("link", { name: "Speaking", exact: true })).toHaveAttribute("href", "/speaking");
  } finally {
    await resetAll(page);
  }
  await expectSpeakingRedirect(browser, "Teaching code to complete beginners");
});

test("Library: books grouped by shelf, quotes as text; hidden until switched on", async ({ page }) => {
  await signIn(page);
  try {
    await page.goto("/admin/library");
    await expect(page.getByRole("heading", { name: "Library", level: 1 })).toBeVisible();
    for (const [title, author, shelf] of [["Deep Work", "Cal Newport", "reading"], ["Atomic Habits", "James Clear", "read"]]) {
      await page.getByRole("button", { name: "Add a book" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Title").fill(title);
      await dialog.getByLabel("Author (optional)").fill(author);
      await dialog.getByLabel("Shelf").selectOption(shelf);
      await expect(dialog.getByText("Cover (optional)")).toBeVisible();
      await dialog.getByRole("button", { name: "Add book" }).click();
      await expect(page.getByText("Added.")).toBeVisible();
      await expect(dialog).toHaveCount(0);
    }
    await page.getByRole("tab", { name: "Quotes" }).click();
    await page.getByRole("button", { name: "Add a quote" }).click();
    await page.getByRole("dialog").getByLabel("Quote").fill("Simplicity is prerequisite for reliability.");
    await page.getByRole("dialog").getByLabel("Who said it (optional)").fill("Edsger W. Dijkstra");
    await page.getByRole("dialog").getByRole("button", { name: "Add quote" }).click();
    await expect(page.getByText("Added.")).toBeVisible();

    await expectHiddenPage(page, "/library", "Deep Work");
    await setFeatures(page, { library: true });
    await page.goto("/library");
    await expect(page.getByRole("main").getByRole("heading", { level: 2 })).toHaveText(["Reading now", "Read", "Words I return to"]);
    await expect(page.locator("section", { has: page.getByRole("heading", { name: "Reading now" }) })).toContainText("Deep Work");
    await expect(page.locator("section", { has: page.getByRole("heading", { name: "Read", exact: true }) })).toContainText("Atomic Habits");
    await expect(page.getByRole("figure")).toContainText("Simplicity is prerequisite for reliability.");
    await expect(page.getByRole("figure")).toContainText("Edsger W. Dijkstra");
  } finally {
    await resetAll(page);
  }
  await expectHiddenPage(page, "/library");
});
