import { expect, test } from "@playwright/test";

/**
 * Phase R7 part 3: Insights, the article, Initiatives, Gallery and Contact. The fixture has one article (no cover,
 * topic "Essays", tag "Fixture"), one initiative, one album and the contact channels.
 */
test.describe("Insights (R7)", () => {
  test("cards get a generated cover; tags sit under More filters; the topic chips filter", async ({ page }) => {
    await page.goto("/insights");
    // Two fixture articles: the newer one leads as the large featured card, the other is in the grid.
    await expect(page.locator(".insight-card[data-featured]")).toHaveCount(1);
    const card = page.locator(".insight-card").filter({ has: page.getByRole("heading", { level: 2, name: "Fixture article", exact: true }) });
    await expect(card.locator(".insight-cover-generated")).toContainText("Fixture article");
    const tags = page.getByRole("list", { name: "Tag" });
    await expect(tags).toBeHidden();
    await page.getByText("More filters").click();
    await expect(tags.getByRole("button", { name: "Fixture", exact: true })).toBeVisible();
    await page.getByRole("list", { name: "Topic" }).getByRole("button", { name: "Essays" }).click();
    await expect(page.locator(".insight-card[data-featured]")).toHaveCount(0); // a filtered list has no lead card
    await expect(page.getByText(/^\d+ of \d+ published articles\.$/)).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Topic pages" }).getByRole("link", { name: "Essays" })).toHaveAttribute("href", "/topics/essays");
  });
});

test.describe("Article (R7)", () => {
  test("topic chip, byline, share links and the author card", async ({ page }) => {
    await page.goto("/insights/fixture-article");
    await expect(page.locator(".article-topic")).toHaveAttribute("href", "/topics/essays");
    const share = page.getByRole("list", { name: "Share this article" });
    await expect(share.getByRole("link")).toHaveCount(4);
    for (const [name, host] of [["X", "x.com"], ["LinkedIn", "linkedin.com"], ["WhatsApp", "wa.me"], ["Facebook", "facebook.com"]]) {
      const link = share.getByRole("link", { name: `Share on ${name} (opens in a new tab)` });
      await expect(link).toHaveAttribute("href", new RegExp(`^https://(www\\.)?${host.replace(".", "\\.")}/.*insights%2Ffixture-article`));
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    await expect(page.getByRole("button", { name: "Copy link" })).toBeVisible();
    const author = page.locator(".article-author");
    await expect(author.getByRole("heading", { name: "About the author" })).toBeVisible();
    await expect(author.getByRole("link", { name: "More about me" })).toHaveAttribute("href", "/about");
  });
});

test.describe("Initiatives, Gallery and Contact (R7)", () => {
  test("initiatives are cards with a stage badge under a hero", async ({ page }) => {
    await page.goto("/initiatives");
    await expect(page.getByRole("heading", { level: 1, name: "Initiatives" })).toBeVisible();
    const card = page.locator(".impact-card").filter({ hasText: "Fixture initiative" });
    await expect(card.getByRole("heading", { level: 3, name: "Fixture initiative" })).toBeVisible();
    await expect(card.locator("[data-stage]")).toHaveCount(1);
  });

  test("gallery albums are cards and album chips filter the photos", async ({ page }) => {
    await page.goto("/gallery");
    await expect(page.getByRole("navigation", { name: "Albums" }).getByRole("link", { name: /Fixture album/ })).toHaveAttribute("href", "/gallery/albums/fixture-album");
    const albums = page.getByRole("list", { name: "Album" });
    await expect(albums.getByRole("button", { name: "All photos" })).toHaveAttribute("aria-pressed", "true");
    await albums.getByRole("button", { name: "Fixture album" }).click();
    await expect(albums.getByRole("button", { name: "Fixture album" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: "Open Fixture photograph" })).toBeVisible();
  });

  test("contact puts the form in a card beside the channel cards; name and email share a row on desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/contact");
    await expect(page.getByRole("heading", { level: 1, name: "Contact" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Send a message" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Ways to connect" })).toBeVisible();
    const name = await page.getByLabel("Name", { exact: true }).boundingBox();
    const email = await page.getByLabel("Email", { exact: true }).boundingBox();
    expect(Math.abs((name?.y ?? 0) - (email?.y ?? 100))).toBeLessThan(4);
    await page.setViewportSize({ width: 390, height: 844 });
    const nameMobile = await page.getByLabel("Name", { exact: true }).boundingBox();
    const emailMobile = await page.getByLabel("Email", { exact: true }).boundingBox();
    expect((emailMobile?.y ?? 0) - (nameMobile?.y ?? 0)).toBeGreaterThan(30);
  });
});
