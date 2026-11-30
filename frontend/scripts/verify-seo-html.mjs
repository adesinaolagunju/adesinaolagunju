// Raw-HTML checks against an explicitly supplied isolated fixture stack.
// Set SEO_TEST_ORIGIN, SEO_TEST_CANONICAL_ORIGIN and SEO_TEST_ARTICLE_SLUG.
const origin = process.env.SEO_TEST_ORIGIN;
const canonicalOrigin = process.env.SEO_TEST_CANONICAL_ORIGIN;
const slug = process.env.SEO_TEST_ARTICLE_SLUG;
if (!origin || !canonicalOrigin || !slug) throw new Error("Isolated SEO fixture settings are required.");
const originUrl = new URL(origin);
if (!["localhost", "127.0.0.1", "[::1]"].includes(originUrl.hostname)) {
  throw new Error("This harness only connects to a local fixture server.");
}
async function html(path) {
  const response = await fetch(new URL(path, origin), { headers: { "User-Agent": "Googlebot" }, redirect: "manual" });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response.text();
}
function requireTest(value, message) {
  if (!value) throw new Error(message);
}
function jsonLd(body) {
  return [...body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((match) => JSON.parse(match[1]));
}
const profile = await html("/profile");
const graphs = jsonLd(profile);
const person = graphs.find((item) => item["@type"] === "ProfilePage")?.mainEntity;
requireTest(person?.["@type"] === "Person" && person["@id"] === `${canonicalOrigin}/profile#person`,
  "Profile Person identifier is missing or inconsistent.");
const article = await html(`/articles/${encodeURIComponent(slug)}`);
const articleGraphs = jsonLd(article);
requireTest(articleGraphs.some((item) => item["@type"] === "Article"), "Article JSON-LD missing.");
requireTest(articleGraphs.some((item) => item["@type"] === "BreadcrumbList"), "Article breadcrumbs missing.");
requireTest(article.includes('property="og:title"') && article.includes('name="twitter:card"'), "Social metadata missing.");
requireTest(article.includes('rel="canonical"') && article.includes(`${canonicalOrigin}/articles/`), "Article canonical missing.");
if (process.env.SEO_TEST_SOFTWARE_SLUG) {
  const project = await html(`/portfolio/${encodeURIComponent(process.env.SEO_TEST_SOFTWARE_SLUG)}`);
  const items = jsonLd(project);
  requireTest(items.some((item) => item["@type"] === "SoftwareApplication"), "SoftwareApplication missing.");
  requireTest(items.some((item) => item["@type"] === "BreadcrumbList"), "Project breadcrumbs missing.");
}
for (const route of ["/admin", "/admin/preview/1", "/search?q=test", "/newsletter/confirm", "/newsletter/unsubscribe"]) {
  requireTest((await html(route)).includes("noindex"), `${route}: noindex missing.`);
}
console.log("Raw HTML SEO smoke checks passed (profile, article, optional software, admin, preview, search and newsletter token pages).");
