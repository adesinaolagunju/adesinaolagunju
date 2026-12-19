import { expect, test, type APIRequestContext } from "@playwright/test";
import { signIn, studioFetch } from "../helpers/studio";

/** Phase 6a: the Studio map, redirects, the dashboard, Needs attention, Profile, Media. Production build, fresh fixture. */
const fixture = "http://127.0.0.1:14201";
const origin = "http://127.0.0.1:14200";

test.afterAll(async ({ request }) => {
  await request.post(`${fixture}/__fixture/reset`);
});

test("the sidebar shows exactly the new map, in order", async ({ page }) => {
  await signIn(page);
  const nav = page.getByRole("navigation", { name: "Studio navigation" });
  const labels = (await nav.getByRole("link").allTextContents()).map((text) => text.trim().replace(/\d+$/, "").trim());
  // Phase R8: grouped as Content (about you and your work), Publish (writing and the rest) and Site.
  expect(labels).toEqual(["Dashboard", "Inbox", "Profile", "Experience", "Work", "Services", "Testimonials", "Insights", "Initiatives", "Speaking",
    "Library", "Gallery", "More content", "Appearance", "Home page", "Header & footer", "Site text", "Pages", "Links page", "Features", "Media", "Settings"]);
  for (const group of ["Content", "Publish", "Site"]) await expect(nav.getByText(group, { exact: true })).toBeVisible();
});

test.describe("old admin URLs redirect permanently", () => {
  const redirects: [string, string][] = [
    ["/admin/profiles", "/admin/profile"],
    ["/admin/profiles/1", "/admin/profile"],
    ["/admin/profiles/1/identity", "/admin/profile#story"],
    ["/admin/profiles/1/career", "/admin/experience"],
    ["/admin/profiles/1/portfolio", "/admin/work"],
    ["/admin/profiles/1/social-links", "/admin/profile#social"],
    ["/admin/writing", "/admin/insights"],
    ["/admin/writing/new", "/admin/insights/new"],
    ["/admin/writing/5", "/admin/insights/5"],
    ["/admin/professional", "/admin/initiatives"],
    ["/admin/editorial", "/admin/services"],
    ["/admin/analytics", "/admin/settings?tab=stats"],
    ["/admin/privacy", "/admin/settings?tab=privacy"],
    ["/admin/security", "/admin/settings?tab=security"],
  ];
  for (const [from, to] of redirects) {
    test(`${from} -> ${to}`, async ({ request }) => {
      const response = await request.get(from, { maxRedirects: 0 });
      expect([301, 308]).toContain(response.status());
      expect(response.headers()["location"]).toBe(to);
    });
  }
});

async function publicAbout(request: APIRequestContext) {
  return (await request.get(`${origin}/about`)).text();
}

test("Go live and Take site offline change what the public site shows", async ({ page, request }) => {
  await signIn(page);
  await page.goto("/admin/dashboard");
  await expect(page.getByRole("heading", { name: "Your site is LIVE" })).toBeVisible();
  await page.getByRole("button", { name: "Take site offline" }).click();
  const dialog = page.getByRole("dialog", { name: "Take the site offline?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Take site offline" }).click();
  await expect(page.getByRole("heading", { name: "Your site is OFFLINE", exact: true })).toBeVisible();
  await expect.poll(async () => (await publicAbout(request)).includes("Fixture biography."), { timeout: 30_000 }).toBe(false);

  await page.getByRole("button", { name: "Go live" }).click();
  await page.getByRole("dialog", { name: "Go live?" }).getByRole("button", { name: "Go live" }).click();
  await expect(page.getByRole("heading", { name: "Your site is LIVE" })).toBeVisible();
  await expect.poll(async () => (await publicAbout(request)).includes("Fixture biography."), { timeout: 30_000 }).toBe(true);
});

test("a published article without a cover is listed, and the item leaves the list once a cover is added", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/dashboard");
  await expect(page.getByRole("heading", { name: "Missing cover images" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Fix" }).first()).toHaveAttribute("href", /\/admin\/insights\/\d+/);
  const article = await studioFetch<{ id: number; revision: number }>(page, "/api/studio/writing-articles/1");
  const saved = await studioFetch(page, "/api/studio/writing-articles/1", "PATCH", { expected_revision: article.data?.revision, cover: 1 });
  expect(saved.status).toBe(200);
  await page.goto("/admin/dashboard");
  await expect(page.getByRole("heading", { name: "Missing cover images" })).toHaveCount(0);
});

test("Profile sections save, and the pillar shows on /about", async ({ page, request }) => {
  await signIn(page);
  await page.goto("/admin/profile");
  await expect(page.getByRole("heading", { name: "Basics" })).toBeVisible();
  await page.getByLabel("Headline").fill("Studio headline 6a");
  await page.getByRole("button", { name: "Save basics" }).click();
  await expect(page.getByText("Basics saved.")).toBeVisible();

  const story = page.locator("#story");
  await story.getByRole("button", { name: "Add story" }).click();
  const form = page.getByRole("form", { name: "Story section form" });
  await form.getByLabel("Title", { exact: false }).fill("Chapter from the Studio");
  await form.getByLabel("Text", { exact: true }).fill("Chapter body written in the Studio.");
  await form.getByRole("button", { name: "Save section" }).click();
  await expect(page.locator("#story span.font-medium", { hasText: "Chapter from the Studio" })).toBeVisible();

  // Editing an existing section must not resend its fixed kind: the real backend rejects that.
  await page.locator("#story li", { hasText: "Chapter from the Studio" }).getByRole("button", { name: /^Edit/ }).click();
  const editForm = page.getByRole("form", { name: "Story section form" });
  await editForm.getByLabel("Title", { exact: false }).fill("Chapter edited in the Studio");
  await editForm.getByRole("button", { name: "Save section" }).click();
  await expect(page.locator("#story span.font-medium", { hasText: "Chapter edited in the Studio" })).toBeVisible();

  const about = await publicAbout(request);
  expect(about).toContain('id="pillars"');
  expect(about).toContain("Fixture pillar");
  expect(about).not.toContain("PRIVATE CHAPTER");
  expect(about).not.toContain("SECRET IDENTITY BODY");
});

test("Media filters and the visibility dialog", async ({ page }) => {
  await signIn(page);
  await page.goto("/admin/media");
  await expect(page.getByRole("heading", { name: "Media" })).toBeVisible();
  const privateFilter = page.getByRole("button", { name: "Private", exact: true });
  await privateFilter.click();
  await expect(privateFilter).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "All", exact: true }).click();
  const toggle = page.getByRole("button", { name: /^Make (private|public)$/ }).first();
  const label = (await toggle.textContent())?.trim() ?? "";
  await toggle.click();
  const question = label === "Make private" ? "Make this image private?" : "Make this image public?";
  const dialog = page.getByRole("dialog", { name: question });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: label === "Make private" ? "Make private" : "Make public" }).click();
  await expect(page.getByText(/Image is now (public|private)\./)).toBeVisible();
});
