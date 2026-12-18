import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectSpeakingRedirect, signIn, studioFetch } from "../helpers/studio";

/**
 * Phase 5b: /about, /experience, /resume.pdf, /initiatives, /services, /contact and navigation.
 * Runs against the production build with a fresh fixture backend (see playwright.config.ts).
 */
const fixture = "http://127.0.0.1:14201";
const origin = "http://127.0.0.1:14200";

// This file changes fixture state (resume toggle, media revision, submissions). Restore the pristine state
// afterwards so the specs that run later see the same data as a fresh run.
test.afterAll(async ({ request }) => {
  await request.post(`${fixture}/__fixture/reset`);
});

async function setResume(request: APIRequestContext, enabled: boolean) {
  const response = await request.post(`${fixture}/__fixture/resume`, { data: { enabled } });
  expect(response.ok()).toBe(true);
}

/**
 * A backend change reaches the prerendered pages through a Studio write that expires the public tags
 * (lib/public-revalidation.ts). Toggling a photo's visibility twice does that.
 */
async function expirePublicCache(page: Page, request: APIRequestContext) {
  const detail = await request.get(`${fixture}/api/v1/admin/media/1`, { headers: { Authorization: "Bearer fixture-access" } });
  const asset = (await detail.json()) as { revision: number };
  const hidden = await studioFetch(page, "/api/media/1/visibility", "POST", { expected_revision: asset.revision, visibility: "private" });
  expect(hidden.status).toBe(200);
  const shown = await studioFetch(page, "/api/media/1/visibility", "POST", { expected_revision: asset.revision + 1, visibility: "public" });
  expect(shown.status).toBe(200);
}

test.describe("redirects (308 to the new homes)", () => {
  const redirects: [string, string][] = [
    ["/profile", "/about"],
    ["/my-story", "/about#story"],
    ["/journey", "/about#timeline"],
    ["/philosophy", "/about#philosophy"],
    ["/vision", "/about#philosophy"],
    ["/influences", "/about#influences"],
    ["/education", "/experience#education"],
    ["/skills", "/experience#skills"],
    ["/certifications", "/experience#credentials"],
    ["/resume", "/experience"],
    ["/teaching", "/initiatives#teaching"],
    ["/media", "/initiatives#media"],
    ["/knowledge", "/"],
    ["/api/resume/fixture", "/resume.pdf"],
  ];
  for (const [from, to] of redirects) {
    test(`${from} -> ${to}`, async ({ request }) => {
      const response = await request.get(from, { maxRedirects: 0 });
      expect([301, 308]).toContain(response.status());
      expect(response.headers()["location"]).toBe(to);
    });
  }
  // Since R10 part 3 /speaking is a page of its own; while it is switched off (the fixture default) it still leads here.
  test("/speaking -> /initiatives#speaking while the Speaking page is off", async ({ browser }) => {
    await expectSpeakingRedirect(browser);
  });
});

test.describe("/about", () => {
  test("sections and anchors are in the HTML without JavaScript", async ({ request }) => {
    const html = await (await request.get("/about")).text();
    for (const id of ["introduction", "story", "timeline", "philosophy", "influences", "chapter-origins"]) {
      expect(html, id).toContain(`id="${id}"`);
    }
    expect(html).toContain('href="#story"');
    expect(html).toContain("Fixture chapter");
    expect(html).toContain("Influence does not imply endorsement.");
    expect(html).toContain('id="pillars"');
  });

  test("ProfilePage and Person JSON-LD use the new @id, and the article author points to it", async ({ request }) => {
    const about = await (await request.get("/about")).text();
    expect(about).toContain('"@type":"ProfilePage"');
    expect(about).toContain(`"@id":"${origin}/about#person"`);
    const article = await (await request.get("/insights/fixture-article")).text();
    expect(article).toContain(`"@id":"${origin}/about#person"`);
    expect(article).not.toContain("/profile#person");
  });

  test("the retired /profile path is no longer in the sitemap", async ({ request }) => {
    const pages = await (await request.get("/sitemaps/pages.xml")).text();
    expect(pages).toContain(`${origin}/about`);
    expect(pages).not.toContain("/profile");
    expect(pages).not.toContain("/knowledge");
  });
});

test.describe("/experience and /resume.pdf", () => {
  test("experience sections render; a confidential role keeps its redaction", async ({ request }) => {
    const html = await (await request.get("/experience")).text();
    for (const id of ["experience", "education", "credentials"]) expect(html, id).toContain(`id="${id}"`);
    expect(html).toContain("Details withheld");
    expect(html).toContain("included without identifying details");
    expect(html).toContain('href="/resume.pdf"');
  });

  test("the PDF is served inline, crawlable and not noindexed", async ({ request }) => {
    const response = await request.get("/resume.pdf");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("application/pdf");
    expect(response.headers()["content-disposition"]).toBe('inline; filename="Adesina-Olagunju-Resume.pdf"');
    expect(response.headers()["x-robots-tag"]).toBeUndefined();
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).not.toMatch(/Disallow:\s*\/resume/);
    expect(robots).not.toMatch(/Disallow:\s*\/$/m);
  });

  test("the PDF is listed in the pages sitemap when enabled", async ({ request }) => {
    const pages = await (await request.get("/sitemaps/pages.xml")).text();
    expect(pages).toContain(`${origin}/resume.pdf`);
  });

  test("the PDF returns 404 once it is disabled and the public cache is expired", async ({ page, request }) => {
    await signIn(page);
    await setResume(request, false);
    try {
      await expirePublicCache(page, request);
      expect((await request.get("/resume.pdf")).status()).toBe(404);
    } finally {
      await setResume(request, true);
      await expirePublicCache(page, request);
      // Regenerate the cached PDF in this process, so the on-disk route cache holds the PDF again for later runs.
      await expect.poll(async () => (await request.get("/resume.pdf")).status(), { timeout: 30_000 }).toBe(200);
    }
  });
});

test.describe("/initiatives, /services and /contact", () => {
  test("initiatives show their stage badge; groups with nothing published are not rendered (R0)", async ({ request }) => {
    const html = await (await request.get("/initiatives")).text();
    expect(html).toContain("Fixture initiative");
    expect(html).toContain('data-stage="experiment"');
    expect(html).toContain('id="initiatives"');
    // The fixture publishes no programmes, teaching resources, talks or media appearances.
    for (const id of ["teaching", "speaking", "media"]) expect(html, id).not.toContain(`id="${id}"`);
    expect(html).not.toContain("Nothing published here yet");
  });

  test("services show published content, related case studies and a discuss link with the enquiry type", async ({ request }) => {
    const html = await (await request.get("/services")).text();
    expect(html).toContain("Fixture service");
    expect(html).toContain("Fixture design");
    expect(html).toContain('href="/work/fixture-project"');
    expect(html).toContain('href="/contact?type=mobile_app"');
    expect(html).toContain("How I work");
    for (const step of ["Enquiry", "Scoping call", "Proposal", "Build", "Handover"]) expect(html).toContain(step);
  });

  test("/contact?type= preselects the enquiry dropdown and the message is stored with that type", async ({ page, request }) => {
    await page.goto("/contact?type=mobile_app");
    await expect(page.getByLabel("Enquiry type")).toHaveValue("mobile_app");
    await page.getByLabel("Name", { exact: true }).fill("Fixture sender");
    await page.getByLabel("Email", { exact: true }).fill("visitor@example.test");
    await page.getByLabel("Subject", { exact: true }).fill("Mobile app enquiry");
    await page.getByLabel("Message", { exact: true }).fill("An isolated fixture enquiry message.");
    await page.getByLabel(/I consent/).check();
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByRole("status")).toContainText("Message sent. I'll reply to");
    const state = (await (await request.get(`${fixture}/__e2e/state`)).json()) as { submissions: { enquiry_type: string }[] };
    expect(state.submissions.at(-1)?.enquiry_type).toBe("mobile_app");
  });
});

test.describe("navigation and homepage", () => {
  test("the header shows only sections with content; the footer adds Experience, Initiatives, Privacy and RSS", async ({ page }) => {
    await page.goto("/");
    const header = page.getByRole("navigation", { name: "Main navigation" });
    for (const label of ["About", "Work", "Services", "Insights", "Gallery", "Contact"]) {
      await expect(header.getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    await expect(header.getByRole("link", { name: "Writing" })).toHaveCount(0);
    await expect(header.getByRole("link", { name: "Résumé" })).toHaveCount(0);
    const footer = page.getByRole("navigation", { name: "Footer navigation" });
    for (const label of ["Experience", "Initiatives", "Privacy", "RSS"]) {
      await expect(footer.getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    await expect(footer.getByRole("link", { name: "Sitemap" })).toHaveCount(0);
  });

  test("the homepage buttons point at the new sections", async ({ request }) => {
    const html = await (await request.get("/")).text();
    expect(html).toContain("Explore my work");
    expect(html).toContain("Read my insights");
    expect(html).toContain("Work with me");
    expect(html).toContain('href="/services"');
    expect(html).not.toContain('href="/journey"');
    expect(html).not.toContain('href="/philosophy"');
  });
});
