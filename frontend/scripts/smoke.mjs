#!/usr/bin/env node
// Smoke test against a real deployment (or the local production build). Prints a pass/fail table and exits 1 on any failure.
//   npm run smoke -- --base https://example.com --api https://api.example.com [--preview] [--bypass-token <token>]
// --preview: the origin is a Vercel preview, so noindex and "Disallow: /" are the expected answers.
// --bypass-token: Vercel Deployment Protection bypass, sent as x-vercel-protection-bypass on every request.
const PUBLIC_PAGES = ["/", "/about", "/work", "/services", "/insights", "/gallery", "/experience", "/initiatives", "/contact", "/privacy"];
const OLD_URLS = [["/portfolio", "/work"], ["/writing", "/insights"], ["/profile", "/about"]];
const CRAWLER_SAMPLE = ["Googlebot", "Bingbot", "GPTBot", "ClaudeBot", "PerplexityBot"];

/** Builds the list of checks from the options and the sitemap. Each check returns { name, ok, detail } (or skip). */
export function parseArgs(argv) {
  const get = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  return { base: get("--base"), api: get("--api"), preview: argv.includes("--preview"), bypass: get("--bypass-token") };
}

function headersFor(bypass) {
  return bypass ? { "x-vercel-protection-bypass": bypass } : {};
}

export async function runSmoke({ base, api, preview = false, bypass = "", fetchImpl = fetch }) {
  const origin = new URL(base).origin;
  const apiOrigin = new URL(api).origin;
  const headers = headersFor(bypass);
  const results = [];
  const record = (name, ok, detail = "") => results.push({ name, ok, detail: String(detail).slice(0, 160) });
  const skip = (name, detail) => results.push({ name, ok: true, skipped: true, detail });
  const get = (url, init = {}) => fetchImpl(url, { headers, redirect: "manual", signal: AbortSignal.timeout(20000), ...init });
  const text = async (url, init) => { const response = await get(url, init); return { response, body: await response.text() }; };

  // The API host
  const ready = await get(`${apiOrigin}/api/v1/health/ready`);
  record("API /api/v1/health/ready is 200", ready.status === 200, `status ${ready.status}`);
  record("API JSON carries X-Robots-Tag noindex, nofollow", /noindex/.test(ready.headers.get("x-robots-tag") ?? ""),
    ready.headers.get("x-robots-tag") ?? "no header");
  const apiRobots = await text(`${apiOrigin}/robots.txt`);
  record("API /robots.txt disallows every crawler", apiRobots.response.status === 200 && /User-agent:\s*\*/i.test(apiRobots.body)
    && /Disallow:\s*\//i.test(apiRobots.body), `status ${apiRobots.response.status}`);

  // The site: pages, home-page headers, robots
  for (const path of PUBLIC_PAGES) {
    const response = await get(`${origin}${path}`);
    record(`site ${path} is 200`, response.status === 200, `status ${response.status}`);
  }
  const home = await get(`${origin}/`);
  record("site has HSTS", Boolean(home.headers.get("strict-transport-security")), home.headers.get("strict-transport-security") ?? "missing");
  record("site has a Content-Security-Policy", Boolean(home.headers.get("content-security-policy")), home.headers.get("content-security-policy") ? "present" : "missing");

  const robots = await text(`${origin}/robots.txt`);
  if (preview) {
    record("preview robots.txt disallows everything", robots.response.status === 200 && /Disallow:\s*\/\s*$/m.test(robots.body)
      && !/Allow:\s*\/\s*$/m.test(robots.body), robots.body.split("\n").slice(0, 3).join(" | "));
  } else {
    const agents = (robots.body.match(/^User-agent:/gim) ?? []).length;
    record("production robots.txt names the crawlers", robots.response.status === 200 && agents >= 20
      && CRAWLER_SAMPLE.every((name) => new RegExp(`^User-agent:\\s*${name}\\s*$`, "im").test(robots.body)), `${agents} user-agent groups`);
    record("production robots.txt lists the sitemap", /^Sitemap:\s*https?:\/\//im.test(robots.body), "Sitemap line");
  }

  // Sitemaps and feeds
  const index = await text(`${origin}/sitemap.xml`);
  record("/sitemap.xml is 200", index.response.status === 200, `status ${index.response.status}`);
  const children = [...index.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());
  const pageUrls = [];
  for (const child of children) {
    const sitemap = await text(child);
    const urls = [...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());
    const lastmods = (sitemap.body.match(/<lastmod>/g) ?? []).length;
    record(`${new URL(child).pathname} is 200 with lastmod on every entry`, sitemap.response.status === 200 && lastmods === urls.length,
      `${urls.length} URLs, ${lastmods} lastmod`);
    pageUrls.push(...urls);
  }
  for (const [name, pattern] of [["article", /\/insights\/[^/]+$/], ["case study", /\/work\/[^/]+$/], ["photo", /\/gallery\/[^/]+$/],
    ["album", /\/gallery\/albums\/[^/]+$/], ["topic", /\/topics\/[^/]+$/]]) {
    const url = pageUrls.find((item) => pattern.test(new URL(item).pathname));
    if (!url) { skip(`a published ${name} (from the sitemap)`, "none published yet"); continue; }
    const response = await get(url);
    record(`a published ${name} (${new URL(url).pathname}) is 200`, response.status === 200, `status ${response.status}`);
  }
  for (const path of ["/llms.txt", "/llms-full.txt", "/feed.xml", "/feed.json", "/manifest.webmanifest", "/icon", "/apple-icon", "/favicon.ico", "/opengraph-image"]) {
    const response = await get(`${origin}${path}`);
    record(`${path} is 200`, response.status === 200, `status ${response.status}`);
  }
  const resume = await get(`${origin}/resume.pdf`);
  if (resume.status === 200) record("/resume.pdf is a PDF", /application\/pdf/.test(resume.headers.get("content-type") ?? ""), resume.headers.get("content-type") ?? "");
  else skip("/resume.pdf", `status ${resume.status} (the résumé is off in Studio)`);

  // An Open Graph image the about page names must be fetchable
  const about = await text(`${origin}/about`);
  const og = /<meta property="og:image" content="([^"]+)"/.exec(about.body)?.[1];
  if (og) {
    const image = await get(og, { redirect: "follow" });
    record("the about page's og:image is fetchable as an image", image.status === 200 && /^image\//.test(image.headers.get("content-type") ?? ""),
      `${image.status} ${image.headers.get("content-type") ?? ""}`);
  } else record("the about page names an og:image", false, "no og:image");

  // Admin is not indexed; old URLs are one permanent redirect; unknown items say so
  const admin = await text(`${origin}/admin`);
  record("/admin has noindex", /noindex/.test(admin.body) || /noindex/.test(admin.response.headers.get("x-robots-tag") ?? ""), `status ${admin.response.status}`);
  for (const [from, to] of OLD_URLS) {
    const response = await get(`${origin}${from}`);
    const location = response.headers.get("location") ?? "";
    record(`${from} is one 308 to ${to}`, response.status === 308 && new URL(location, origin).pathname === to,
      `status ${response.status} -> ${location}`);
  }
  const missing = await text(`${origin}/insights/smoke-no-such-article-0000`);
  // Known deviation (phase 5 unsure item 1): an unknown slug may answer 200 with noindex instead of 404. Either is accepted,
  // but the not-found copy must be there and the page must not be indexed.
  const notIndexed = missing.response.status === 404 || /noindex/.test(missing.response.headers.get("x-robots-tag") ?? "") || /name="robots" content="[^"]*noindex/.test(missing.body);
  record("an unknown article shows the not-found copy and is not indexed", /could not be found/i.test(missing.body) && notIndexed,
    `status ${missing.response.status}`);
  return results;
}

export function table(results) {
  const rows = results.map((item) => `${item.skipped ? "SKIP" : item.ok ? "PASS" : "FAIL"}  ${item.name}${item.detail ? `  (${item.detail})` : ""}`);
  const failed = results.filter((item) => !item.ok).length;
  return [...rows, "", `${results.length - failed - results.filter((item) => item.skipped).length} passed, ${failed} failed, ${results.filter((item) => item.skipped).length} skipped`].join("\n");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.base || !args.api) {
    console.error("Usage: npm run smoke -- --base <site origin> --api <backend origin> [--preview] [--bypass-token <token>]");
    process.exit(2);
  }
  const results = await runSmoke({ base: args.base, api: args.api, preview: args.preview, bypass: args.bypass });
  console.log(table(results));
  process.exit(results.some((item) => !item.ok) ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => { console.error("Smoke test could not run:", error.message); process.exit(1); });
