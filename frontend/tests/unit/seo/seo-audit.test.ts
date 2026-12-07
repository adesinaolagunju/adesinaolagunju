import { describe, expect, it } from "vitest";
import { auditHtml, markdownSummary, normalise, runAudit } from "@/scripts/seo-audit.mjs";

const URL_ = "https://owner.example/about";
const DESCRIPTION = "Fixture biography about the owner, their roles, skills and the work they publish on this site.";

function page(overrides: Record<string, string> = {}) {
  const parts = {
    title: "About Fixture | Fixture author", description: DESCRIPTION, canonical: `<link rel="canonical" href="${URL_}"/>`,
    robots: "", lang: '<html lang="en-GB">', body: "<h1>About</h1><img src=\"/a.png\" alt=\"Portrait\"/>", og: '<meta property="og:image" content="https://owner.example/opengraph-image"/>',
    jsonld: '<script type="application/ld+json">{"@context":"https://schema.org"}</script>',
    ...overrides,
  };
  return `<!DOCTYPE html>${parts.lang}<head><title>${parts.title}</title><meta name="description" content="${parts.description}"/>${parts.canonical}${parts.robots ? `<meta name="robots" content="${parts.robots}"/>` : ""}${parts.og}${parts.jsonld}</head><body>${parts.body}</body></html>`;
}

describe("normalise", () => {
  it("drops the fragment and a trailing slash on a non-root path, so canonicals compare", () => {
    expect(normalise("https://owner.example/about/")).toBe(normalise("https://owner.example/about"));
    expect(normalise("https://owner.example/services#web")).toBe("https://owner.example/services");
    expect(normalise("https://owner.example/")).toBe("https://owner.example");
  });
});

describe("auditHtml", () => {
  it("passes a well-formed page", () => {
    const audit = auditHtml(page(), URL_);
    expect(audit.errors).toEqual([]);
    expect(audit.descriptionLength).toBe(DESCRIPTION.length);
    expect(audit.jsonLdBlocks).toBe(1);
  });

  it("reports each failed check", () => {
    const messages = (html: string) => auditHtml(html, URL_).errors.join(" | ");
    expect(messages(page({ body: "<h1>a</h1><h1>b</h1>" }))).toMatch(/expected one <h1>, found 2/);
    expect(messages(page({ description: "Too short." }))).toMatch(/meta description is 10 characters/);
    expect(messages(page({ canonical: '<link rel="canonical" href="https://owner.example/other"/>' }))).toMatch(/is not this page/);
    expect(messages(page({ canonical: '<link rel="canonical" href="/about"/>' }))).toMatch(/not absolute/);
    expect(messages(page({ robots: "noindex, follow" }))).toMatch(/robots is "noindex, follow"/);
    expect(messages(page({ lang: "<html>" }))).toMatch(/no lang/);
    expect(messages(page({ body: '<h1>x</h1><img src="/a.png"/>' }))).toMatch(/1 <img> without alt/);
    expect(messages(page({ jsonld: '<script type="application/ld+json">{bad</script>' }))).toMatch(/do not parse/);
  });
});

describe("runAudit", () => {
  it("walks the sitemap index, checks each page and reports a broken internal link", async () => {
    const base = "https://owner.example";
    const responses: Record<string, { status: number; body?: string; headers?: Record<string, string> }> = {
      [`${base}/sitemap.xml`]: { status: 200, body: `<sitemapindex><sitemap><loc>${base}/sitemaps/pages.xml</loc></sitemap></sitemapindex>` },
      [`${base}/sitemaps/pages.xml`]: { status: 200, body: `<urlset><url><loc>${URL_}</loc></url></urlset>` },
      [URL_]: { status: 200, headers: { "content-type": "text/html; charset=utf-8" }, body: page({ body: '<h1>About</h1><a href="/missing">x</a><img src="/a.png" alt="x"/>' }) },
      [`${base}/opengraph-image`]: { status: 200, headers: { "content-type": "image/png" } },
      [`${base}/missing`]: { status: 404 },
    };
    const fetchImpl = async (url: string) => {
      const entry = responses[url] ?? { status: 404 };
      return { status: entry.status, body: entry.body ?? "", location: null,
        headers: { get: (name: string) => entry.headers?.[name.toLowerCase()] ?? null } };
    };
    const result = await runAudit(base, { fetchImpl });
    expect(result.urls).toBe(1);
    const about = result.pages.find((item: { url: string }) => item.url === URL_);
    expect(about.errors.join(" ")).toMatch(/broken internal links: https:\/\/owner\.example\/missing \(404\)/);
    expect(result.summary.errors).toBeGreaterThan(0);
    expect(markdownSummary(result)).toContain("Errors:");
  });

  it("checks a non-HTML sitemap entry (the résumé PDF) by status and type only", async () => {
    const base = "https://owner.example";
    const fetchImpl = async (url: string) => url === `${base}/sitemap.xml`
      ? { status: 200, body: `<sitemapindex><sitemap><loc>${base}/sitemaps/pages.xml</loc></sitemap></sitemapindex>`, headers: { get: () => null } }
      : url === `${base}/sitemaps/pages.xml` ? { status: 200, body: `<urlset><url><loc>${base}/resume.pdf</loc></url></urlset>`, headers: { get: () => null } }
      : { status: 200, body: "%PDF-1.7", headers: { get: (name: string) => name === "content-type" ? "application/pdf" : null } };
    const result = await runAudit(base, { fetchImpl });
    expect(result.pages[0].errors).toEqual([]);
    expect(result.pages[0].contentType).toBe("application/pdf");
  });

  it("flags a sitemap URL that does not return 200", async () => {
    const base = "https://owner.example";
    const fetchImpl = async (url: string) => url === `${base}/sitemap.xml`
      ? { status: 200, body: `<sitemapindex><sitemap><loc>${base}/sitemaps/pages.xml</loc></sitemap></sitemapindex>`, headers: { get: () => null } }
      : url === `${base}/sitemaps/pages.xml` ? { status: 200, body: `<urlset><url><loc>${URL_}</loc></url></urlset>`, headers: { get: () => null } }
      : { status: 503, body: "", headers: { get: () => null }, location: null };
    const result = await runAudit(base, { fetchImpl });
    expect(result.pages[0].errors.join(" ")).toMatch(/status 503/);
  });
});
