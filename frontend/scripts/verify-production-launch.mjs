// Read-only production launch checks. Set LAUNCH_SITE_ORIGIN to the owner-approved
// HTTPS canonical origin. This script never writes, authenticates, deploys, or sends email.
// Optional: LAUNCH_ALTERNATE_ORIGINS, LAUNCH_PUBLIC_PATHS, LAUNCH_ADMIN_PATH,
// LAUNCH_CHECK_LINKS, LAUNCH_TIMEOUT_MS.

let passed = 0;
let warnings = 0;
let failures = 0;

function pass(label, detail = "") {
  passed += 1;
  console.log(`[PASS] ${label}${detail ? `: ${detail}` : ""}`);
}
function warn(label, detail = "") {
  warnings += 1;
  console.log(`[WARN] ${label}${detail ? `: ${detail}` : ""}`);
}
function fail(label, detail = "") {
  failures += 1;
  console.log(`[FAIL] ${label}${detail ? `: ${detail}` : ""}`);
}
function skip(label, detail = "") {
  console.log(`[SKIP] ${label}${detail ? `: ${detail}` : ""}`);
}
function stop(message) {
  console.error(`[FAIL] ${message}`);
  process.exitCode = 1;
}
function isFixtureHost(host) {
  const value = String(host ?? "").toLowerCase();
  return value === "localhost" || value.endsWith(".localhost") || value === "127.0.0.1"
    || value === "::1" || value === "[::1]" || value.endsWith(".test")
    || value.endsWith(".example") || value.endsWith(".invalid")
    || ["example.com", "example.org", "example.net"].includes(value);
}
function parseOrigin(raw, label, httpsOnly) {
  let url;
  try { url = new URL(raw); } catch { stop(`${label} must be an HTTP(S) origin-only URL.`); return null; }
  if (!["http:", "https:"].includes(url.protocol) || (httpsOnly && url.protocol !== "https:")
    || url.username || url.password || url.pathname !== "/" || url.search || url.hash
    || isFixtureHost(url.hostname)) {
    stop(`${label} is missing or unsuitable for a production launch check.`);
    return null;
  }
  return url;
}
function decode(value) {
  return value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}
function splitEnv(name, fallback) {
  const raw = process.env[name];
  if (!raw || !raw.trim()) return fallback;
  return raw.split(",").map((item) => item.trim()).filter(Boolean);
}
function enabled(name) {
  return ["1", "true", "yes", "on"].includes((process.env[name] ?? "").toLowerCase());
}

const rawOrigin = process.env.LAUNCH_SITE_ORIGIN;
if (!rawOrigin) {
  stop("LAUNCH_SITE_ORIGIN is required; set it only to the owner-approved canonical HTTPS origin.");
}
const origin = rawOrigin ? parseOrigin(rawOrigin, "LAUNCH_SITE_ORIGIN", true) : null;
if (!origin) process.exit(1);

const canonicalOrigin = origin.origin;
const timeoutMs = Number.parseInt(process.env.LAUNCH_TIMEOUT_MS ?? "10000", 10);
if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 60000) {
  stop("LAUNCH_TIMEOUT_MS must be an integer between 1000 and 60000.");
  process.exit(1);
}
const adminPath = process.env.LAUNCH_ADMIN_PATH ?? "/admin";
const checkLinks = enabled("LAUNCH_CHECK_LINKS");

const publicPaths = splitEnv("LAUNCH_PUBLIC_PATHS", ["/"]).map((path) => {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("..")) {
    stop("LAUNCH_PUBLIC_PATHS entries must be origin-relative paths without '..' segments.");
    return null;
  }
  try {
    const url = new URL(path, canonicalOrigin);
    return url.origin === canonicalOrigin ? `${url.pathname}${url.search}` : null;
  } catch { return null; }
}).filter(Boolean);
if (publicPaths.length === 0) {
  stop("At least one valid LAUNCH_PUBLIC_PATHS entry is required.");
  process.exit(1);
}

async function request(target, options = {}) {
  const url = new URL(target, canonicalOrigin);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: options.redirect ?? "follow",
      signal: controller.signal,
      headers: { "User-Agent": "LaunchVerification/1.0", ...(options.headers ?? {}) },
    });
    return { response, url };
  } finally {
    clearTimeout(timer);
  }
}
async function text(target, options = {}) {
  const { response } = await request(target, options);
  return { response, body: await response.text() };
}
function expectStatus(label, response, statuses = [200]) {
  if (statuses.includes(response.status)) {
    pass(label, `HTTP ${response.status}`);
    return true;
  }
  fail(label, `HTTP ${response.status}`);
  return false;
}
async function checkRedirect(from, to, label) {
  try {
    const { response } = await request(from, { redirect: "manual" });
    const location = response.headers.get("location");
    if ([301, 308].includes(response.status) && location === to) {
      pass(label, `HTTP ${response.status} -> ${to}`);
    } else if ([302, 307].includes(response.status) && location === to) {
      warn(label, `HTTP ${response.status} -> ${to}; a permanent 301/308 is recommended`);
    } else {
      fail(label, `HTTP ${response.status}, location=${location ?? "none"}; expected ${to}`);
    }
  } catch (error) {
    warn(label, `unreachable (${error.name})`);
  }
}

console.log(`Production launch checks for ${canonicalOrigin} (read-only).`);

// Canonical-host redirects are provider/DNS configuration, not application routes.
await checkRedirect(`http://${origin.host}/`, `${canonicalOrigin}/`, "HTTP-to-HTTPS canonical redirect");
const alternates = splitEnv("LAUNCH_ALTERNATE_ORIGINS", []);
for (const raw of alternates) {
  const alternate = parseOrigin(raw, "LAUNCH_ALTERNATE_ORIGINS entry", false);
  if (!alternate || alternate.origin === canonicalOrigin) {
    warn("Alternate-origin redirect", "skipped an invalid or duplicate entry");
    continue;
  }
  await checkRedirect(`${alternate.origin}/`, `${canonicalOrigin}/`, `Redirect from ${alternate.host}`);
}

try {
  const { response, body } = await text("/robots.txt");
  if (expectStatus("robots.txt", response)) {
    if (/user-agent:\s*\*/i.test(body)) pass("robots.txt wildcard group"); else fail("robots.txt wildcard group");
    if (body.includes(`Sitemap: ${canonicalOrigin}/sitemap.xml`)) pass("robots.txt sitemap reference");
    else fail("robots.txt sitemap reference");
    if (/^disallow:\s*\/\s*$/im.test(body)) fail("robots.txt must not disallow the whole site in production");
    else pass("robots.txt allows public crawling");
    const robotsHeader = response.headers.get("x-robots-tag") ?? "";
    if (/noindex/i.test(robotsHeader)) fail("robots.txt unexpectedly carries noindex"); else pass("robots.txt has no noindex header");
  }
} catch (error) { fail("robots.txt", `request failed (${error.name})`); }

try {
  const { response, body } = await text("/sitemap.xml");
  if (expectStatus("sitemap index", response)) {
    const locations = [...body.matchAll(/<loc>([\s\S]*?)<\/loc>/g)].map((match) => decode(match[1]));
    const children = locations.filter((loc) => loc.startsWith(`${canonicalOrigin}/sitemaps/`));
    if (children.length === 4) pass("sitemap index lists four child sitemaps", children.length.toString());
    else fail("sitemap index child count", `expected 4, found ${children.length}`);
    for (const child of children) {
      try {
        const result = await text(child, { redirect: "manual" });
        if (!expectStatus(`Sitemap ${new URL(child).pathname}`, result.response)) continue;
        const childLocations = [...result.body.matchAll(/<loc>([\s\S]*?)<\/loc>/g)].map((match) => decode(match[1]));
        const foreign = childLocations.filter((loc) => {
          try { return new URL(loc).origin !== canonicalOrigin; } catch { return true; }
        });
        if (foreign.length === 0) pass(`Sitemap ${new URL(child).pathname}`, `${childLocations.length} canonical URL(s)`);
        else fail(`Sitemap ${new URL(child).pathname}`, `${foreign.length} non-canonical URL(s)`);
      } catch (error) {
        fail(`Sitemap ${new URL(child).pathname}`, `request failed (${error.name})`);
      }
    }
  }
} catch (error) { fail("sitemap index", `request failed (${error.name})`); }

try {
  const { response, body } = await text("/feed.xml");
  if (expectStatus("RSS feed", response)) {
    if (/<rss[\s>]/i.test(body) && body.includes(`${canonicalOrigin}/`)) pass("RSS feed canonical link");
    else fail("RSS feed structure or canonical link");
  }
} catch (error) { fail("RSS feed", `request failed (${error.name})`); }

try {
  const { response, body } = await text("/feed.json");
  if (expectStatus("JSON feed", response)) {
    const feed = JSON.parse(body);
    if (feed.version?.startsWith("https://jsonfeed.org/version/")
      && feed.home_page_url === `${canonicalOrigin}/` && feed.feed_url === `${canonicalOrigin}/feed.json`) {
      pass("JSON Feed 1.1 canonical metadata", `${feed.items?.length ?? 0} item(s)`);
    } else {
      fail("JSON Feed 1.1 canonical metadata");
    }
  }
} catch (error) { fail("JSON feed", `parse or request failed (${error.name})`); }

const checkedLinks = new Set();
async function checkPublicLinks(body, label) {
  if (!checkLinks) return;
  const hrefs = [...body.matchAll(/href=["']([^"']+)["']/gi)].map((match) => decode(match[1]));
  const candidates = [...new Set(hrefs.filter((href) => href.startsWith("/") && !href.startsWith("//")
    && !href.startsWith("/_next/") && !href.startsWith("/api/") && !href.startsWith("/admin")
    && !href.startsWith("/newsletter") && !href.includes("..")))];
  for (const href of candidates) {
    if (checkedLinks.size >= 25) {
      warn("Public link crawl", "stopped at the 25-link bound");
      break;
    }
    if (checkedLinks.has(href)) continue;
    checkedLinks.add(href);
    try {
      const { response } = await request(href, { redirect: "manual" });
      const location = response.headers.get("location") ?? "";
      if (response.ok || ([301, 308].includes(response.status) && location.startsWith(canonicalOrigin))) {
        pass(`${label} link ${href}`, `HTTP ${response.status}`);
      } else {
        fail(`${label} link ${href}`, `HTTP ${response.status}`);
      }
    } catch (error) {
      fail(`${label} link ${href}`, `request failed (${error.name})`);
    }
  }
}

for (const path of publicPaths) {
  try {
    const { response, body } = await text(path);
    if (!expectStatus(`Public page ${path}`, response)) continue;
    if ((response.headers.get("content-type") ?? "").includes("text/html")) pass(`HTML content type ${path}`);
    else fail(`HTML content type ${path}`);
    const expectedCanonical = new URL(path, canonicalOrigin).href;
    const canonicalMatch = body.match(/<link[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>/i)
      ?? body.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["'][^>]*>/i);
    const foundCanonical = canonicalMatch ? decode(canonicalMatch[1]) : "";
    if (foundCanonical === expectedCanonical) pass(`Canonical metadata ${path}`, foundCanonical);
    else fail(`Canonical metadata ${path}`, `expected ${expectedCanonical}, found ${foundCanonical || "none"}`);
    if (/<title>[\s\S]*?<\/title>/i.test(body)) pass(`Page title ${path}`); else fail(`Page title ${path}`);
    const robotsHeader = response.headers.get("x-robots-tag") ?? "";
    const robotsMeta = [...body.matchAll(/<meta[^>]+name=["']robots["'][^>]*>/gi)].map((match) => match[0]).join(" ");
    if (/noindex|noarchive/i.test(`${robotsHeader} ${robotsMeta}`)) fail(`Public page ${path} unexpectedly asks crawlers not to index`);
    else pass(`Public page ${path} is indexable`);
    const jsonLd = [...body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    if (jsonLd.length > 0) pass(`Structured data ${path}`, `${jsonLd.length} block(s)`);
    else warn(`Structured data ${path}`, "no JSON-LD block found");
    await checkPublicLinks(body, path);
  } catch (error) {
    fail(`Public page ${path}`, `request failed (${error.name})`);
  }
}
if (!checkLinks) skip("Public link crawl", "set LAUNCH_CHECK_LINKS=1 to enable bounded same-origin link checks");

try {
  const { response, body } = await text(adminPath, { redirect: "manual" });
  if (expectStatus("Admin sign-in page", response)) {
    const robotsHeader = response.headers.get("x-robots-tag") ?? "";
    const cacheHeader = response.headers.get("cache-control") ?? "";
    if (/noindex/i.test(robotsHeader) || /noindex/i.test(body)) pass("Admin sign-in noindex");
    else fail("Admin sign-in noindex");
    if (/no-store/i.test(cacheHeader)) pass("Admin sign-in no-store"); else fail("Admin sign-in no-store");
    if (body.includes("Administrator sign in")) pass("Admin sign-in page content");
    else warn("Admin sign-in page content", "confirm the expected login UI manually");
  }
} catch (error) { fail("Admin sign-in page", `request failed (${error.name})`); }

// Security headers are emitted by the application; the edge may add more.
try {
  const { response } = await request("/");
  if (response.headers.has("content-security-policy")) pass("Content-Security-Policy header");
  else fail("Content-Security-Policy header");
  const hsts = response.headers.get("strict-transport-security") ?? "";
  const maxAge = Number.parseInt(hsts.match(/max-age=(\d+)/i)?.[1] ?? "0", 10);
  if (maxAge >= 31536000) pass("HSTS header", "one-year minimum");
  else warn("HSTS header", "missing or shorter than one year; confirm edge configuration");
} catch (error) { fail("Security headers", `request failed (${error.name})`); }

console.log(`Launch verification summary: ${passed} passed, ${warnings} warning(s), ${failures} failure(s).`);
if (failures > 0) process.exitCode = 1;
