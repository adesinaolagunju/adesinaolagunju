#!/usr/bin/env node
// Site-wide SEO audit. Reads /sitemap.xml and every child sitemap, fetches every URL and checks the head, the body and
// the links. Writes <out-dir>/seo-audit.json and <out-dir>/seo-audit.md and exits 1 when there is any error.
//   npm run seo:audit -- --base https://example.com [--out-dir ../report/70-current-state-audit/assets/phase-8b]
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join, resolve } from "node:path";

export const TITLE_MIN = 70;
export const DESCRIPTION_MIN = 70;
export const DESCRIPTION_MAX = 160;
const CONCURRENCY = 6;
const TIMEOUT_MS = 20_000;

function decode(value) {
  return value.replace(/&quot;/g, '"').replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function locs(xml) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((match) => decode(match[1].trim()));
}

/** A URL without its fragment and a trailing slash on a non-root path, for comparing canonicals. */
export function normalise(url) {
  const parsed = new URL(url);
  parsed.hash = "";
  if (parsed.pathname !== "/" && parsed.pathname.endsWith("/")) parsed.pathname = parsed.pathname.slice(0, -1);
  return parsed.href.replace(/\/$/, "");
}

async function get(url, { redirect = "manual", headers = {} } = {}) {
  const response = await fetch(url, { redirect, signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "User-Agent": "seo-audit", ...headers } });
  const body = response.status >= 300 && response.status < 400 ? "" : await response.text().catch(() => "");
  return { status: response.status, headers: response.headers, body, location: response.headers.get("location") };
}

/** Every <a href> and <img> of a page, plus the head checks. Pure over the HTML, so it can be tested. */
export function auditHtml(html, url, { preview = false } = {}) {
  const errors = [];
  const warnings = [];
  const pageErrors = (message) => errors.push(message);
  const h1s = (html.match(/<h1[\s>]/g) ?? []).length;
  if (h1s !== 1) pageErrors(`expected one <h1>, found ${h1s}`);
  const titles = [...html.matchAll(/<title>([^<]*)<\/title>/g)].map((match) => decode(match[1]).trim());
  const title = titles[0] ?? "";
  if (!title) pageErrors("missing <title>");
  const description = decode(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? "");
  if (!description) pageErrors("missing meta description");
  else if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX) {
    pageErrors(`meta description is ${description.length} characters (70-160)`);
  }
  const canonicals = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((match) => decode(match[1]));
  if (canonicals.length !== 1) pageErrors(`expected one canonical, found ${canonicals.length}`);
  else {
    let absolute = false;
    try { absolute = /^https?:\/\//.test(canonicals[0]) && new URL(canonicals[0]).href.length > 0; } catch { absolute = false; }
    if (!absolute) pageErrors(`canonical is not absolute: ${canonicals[0]}`);
    else if (normalise(canonicals[0]) !== normalise(url)) pageErrors(`canonical ${canonicals[0]} is not this page`);
  }
  const robots = /<meta name="robots" content="([^"]*)"/.exec(html)?.[1] ?? "";
  if (/noindex/i.test(robots) && !preview) pageErrors(`robots is "${robots}" (a sitemap URL must be indexable)`);
  if (!/<html[^>]*\slang="[a-zA-Z-]+"/.test(html)) pageErrors("html has no lang");
  const ogImage = /<meta property="og:image" content="([^"]*)"/.exec(html)?.[1];
  const images = [...html.matchAll(/<img\b[^>]*>/g)].map((match) => match[0]);
  const missingAlt = images.filter((tag) => !/\salt="/.test(tag)).length;
  if (missingAlt) pageErrors(`${missingAlt} <img> without alt`);
  const jsonLd = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const jsonLdBad = jsonLd.filter((raw) => { try { JSON.parse(raw); return false; } catch { return true; } }).length;
  if (jsonLdBad) pageErrors(`${jsonLdBad} JSON-LD block(s) do not parse`);
  const links = [...html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((match) => decode(match[1]));
  return { title, titleLength: title.length, description, descriptionLength: description.length, h1s, canonical: canonicals[0] ?? null,
    robots: robots || "index", ogImage: ogImage ? decode(ogImage) : null, imagesWithoutAlt: missingAlt, jsonLdBlocks: jsonLd.length,
    jsonLdInvalid: jsonLdBad, links, errors, warnings };
}

/** Runs the audit against `base`. `fetchImpl` is injectable for tests. */
export async function runAudit(base, { fetchImpl = get, log = () => {}, imageOrigin = null, preview = false, bypass = "" } = {}) {
  // Vercel Deployment Protection: the bypass token is sent with every request when given.
  const extra = bypass ? { "x-vercel-protection-bypass": bypass } : {};
  const origin = new URL(base).origin;
  const sitemapIndex = await fetchImpl(`${origin}/sitemap.xml`, { redirect: "follow", headers: extra });
  const children = locs(sitemapIndex.body);
  const sitemapUrls = [];
  for (const child of children.length ? children : [`${origin}/sitemaps/pages.xml`]) {
    const response = await fetchImpl(child, { redirect: "follow", headers: extra });
    if (response.status === 200) sitemapUrls.push(...locs(response.body));
    else sitemapUrls.push(`!${child} ${response.status}`);
  }
  const unique = [...new Set(sitemapUrls)];
  const pages = [];
  const titles = new Map();
  const linkStatus = new Map();
  const checkLink = async (href) => {
    if (linkStatus.has(href)) return linkStatus.get(href);
    const response = await fetchImpl(href, { redirect: "manual", headers: extra });
    const ok = response.status === 200 || (response.status >= 300 && response.status < 400);
    linkStatus.set(href, { status: response.status, ok });
    return linkStatus.get(href);
  };
  const queue = unique.slice();
  async function worker() {
    while (queue.length) {
      const url = queue.shift();
      if (url.startsWith("!")) { pages.push({ url, errors: [`sitemap could not be read: ${url.slice(1)}`], warnings: [] }); continue; }
      log(url);
      const response = await fetchImpl(url, { redirect: "manual", headers: extra });
      let finalResponse = response;
      // One redirect hop is expected for some URLs (a warning, not an error); the hop must end at a 200.
      const redirectWarnings = [];
      if (response.status >= 300 && response.status < 400) {
        redirectWarnings.push(`redirect ${response.status} from a sitemap URL to ${response.location}`);
        finalResponse = await fetchImpl(new URL(response.location, url).href, { redirect: "manual", headers: extra });
      }
      if (finalResponse.status !== 200) {
        pages.push({ url, status: finalResponse.status, errors: [`status ${finalResponse.status} (expected 200)`], warnings: redirectWarnings });
        continue;
      }
      const type = finalResponse.headers?.get?.("content-type") ?? "";
      if (!type.startsWith("text/html")) {
        // A non-HTML sitemap entry (the résumé PDF): its status and type are the whole check.
        const kind = type.split(";")[0] || "none";
        pages.push({ url, status: 200, contentType: kind, errors: kind === "none" ? ["no content type"] : [], warnings: redirectWarnings });
        continue;
      }
      const audit = auditHtml(finalResponse.body, url, { preview });
      const errors = [...audit.errors];
      const warnings = [...redirectWarnings, ...audit.warnings];
      if (audit.title) {
        if (audit.titleLength < 1) errors.push("empty title");
        const seen = titles.get(audit.title);
        if (seen) errors.push(`title repeats ${seen}`);
        else titles.set(audit.title, url);
      }
      if (!audit.ogImage) errors.push("no og:image");
      else {
        // Local runs may fetch Cloudinary images through the fixture's image host (imageOrigin); the report keeps the real URL.
        const imageUrl = imageOrigin && new URL(audit.ogImage).hostname === "res.cloudinary.com"
          ? new URL(new URL(audit.ogImage).pathname + new URL(audit.ogImage).search, imageOrigin).href : audit.ogImage;
        const image = await fetchImpl(imageUrl, { redirect: "follow", headers: extra });
        const type = image.headers?.get?.("content-type") ?? "";
        if (image.status !== 200 || !type.startsWith("image/")) errors.push(`og:image ${audit.ogImage} is ${image.status} ${type}`);
      }
      const internal = [...new Set(audit.links.flatMap((href) => {
        let target;
        try { target = new URL(href, url); } catch { return []; }
        if (!["http:", "https:"].includes(target.protocol) || target.origin !== origin) return [];
        target.hash = "";
        return [target.href];
      }))];
      const broken = [];
      for (const href of internal) {
        if (new URL(href).pathname.startsWith("/admin")) { errors.push(`links to ${href}`); continue; }
        const result = await checkLink(href);
        if (!result.ok) broken.push(`${href} (${result.status})`);
      }
      if (broken.length) errors.push(`broken internal links: ${broken.join(", ")}`);
      pages.push({ url, status: 200, title: audit.title, titleLength: audit.titleLength, descriptionLength: audit.descriptionLength,
        h1s: audit.h1s, canonical: audit.canonical, robots: audit.robots, ogImage: audit.ogImage, imagesWithoutAlt: audit.imagesWithoutAlt,
        jsonLdBlocks: audit.jsonLdBlocks, jsonLdInvalid: audit.jsonLdInvalid, internalLinks: internal.length, errors, warnings });
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const errorCount = pages.reduce((sum, page) => sum + page.errors.length, 0);
  const warningCount = pages.reduce((sum, page) => sum + page.warnings.length, 0);
  return { base: origin, generatedAt: new Date().toISOString(), urls: unique.length,
    summary: { pages: pages.length, errors: errorCount, warnings: warningCount, pagesWithErrors: pages.filter((page) => page.errors.length).length },
    linksChecked: linkStatus.size, pages };
}

export function markdownSummary(result) {
  const lines = [`# SEO audit: ${result.base}`, "", `Generated ${result.generatedAt}. ${result.urls} sitemap URLs, ` +
    `${result.summary.pages} pages checked, ${result.linksChecked} internal links checked.`, "",
    `**Errors: ${result.summary.errors}** (on ${result.summary.pagesWithErrors} page(s)). Warnings: ${result.summary.warnings}.`, ""];
  lines.push("| URL | Status | Title | Description | Canonical | og:image | Errors |", "|---|---|---|---|---|---|---|");
  for (const page of result.pages) {
    const cells = [page.url, page.status ?? "-", page.titleLength ?? "-", page.descriptionLength ?? "-",
      page.canonical ? "yes" : "no", page.ogImage ? "yes" : "no", page.errors.length ? page.errors.join("; ").replace(/\|/g, "\\|") : "none"];
    lines.push(`| ${cells.join(" | ")} |`);
  }
  return lines.join("\n") + "\n";
}

async function main() {
  const args = process.argv.slice(2);
  const index = args.indexOf("--base");
  const base = index >= 0 ? args[index + 1] : undefined;
  if (!base) { console.error("Usage: npm run seo:audit -- --base <origin>"); process.exit(2); }
  const outIndex = args.indexOf("--out-dir");
  const outDir = resolve(outIndex >= 0 ? args[outIndex + 1] : join(fileURLToPath(new URL(".", import.meta.url)), "../../report/70-current-state-audit/assets/phase-8b"));
  const imageIndex = args.indexOf("--image-origin");
  const imageOrigin = imageIndex >= 0 ? args[imageIndex + 1] : null;
  const bypassIndex = args.indexOf("--bypass-token");
  const bypass = bypassIndex >= 0 ? args[bypassIndex + 1] : "";
  const preview = args.includes("--preview");
  const result = await runAudit(base, { log: () => {}, imageOrigin, preview, bypass });
  result.preview = preview;
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, "seo-audit.json"), JSON.stringify(result, null, 2) + "\n");
  await writeFile(join(outDir, "seo-audit.md"), markdownSummary(result));
  console.log(`SEO audit ${result.base}: ${result.summary.pages} pages, ${result.summary.errors} error(s), ${result.summary.warnings} warning(s). Written to ${outDir}.`);
  process.exit(result.summary.errors ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((error) => { console.error("SEO audit failed:", error.message); process.exit(1); });
