// Lighthouse (mobile preset) against a running production build: `next start` on 14200 with the fixture (14201)
// and the isolated image host (14203) up. Chromium is the Playwright binary; res.cloudinary.com is mapped to the
// image host, and its self-signed certificate is accepted (test host only). Prints a table and writes JSON.
//
// Usage: node tests/e2e/lighthouse.mjs /  /insights/fixture-article  ...
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";
import { launch } from "chrome-launcher";
import lighthouse from "lighthouse";

const here = path.dirname(fileURLToPath(import.meta.url));
const origin = "http://127.0.0.1:14200";
const chromePath = process.env.CHROME_PATH ??
  path.join(homedir(), ".cache", "ms-playwright", "chromium-1255", "chrome-linux64", "chrome");
if (!existsSync(chromePath)) throw new Error(`Chromium not found at ${chromePath}; set CHROME_PATH`);

const paths = process.argv.slice(2).length ? process.argv.slice(2) : ["/"];
const chrome = await launch({
  chromePath,
  chromeFlags: [
    "--headless=new", "--no-sandbox", "--ignore-certificate-errors",
    "--host-resolver-rules=MAP res.cloudinary.com 127.0.0.1:14203",
  ],
});

const rows = [];
try {
  for (const route of paths) {
    const result = await lighthouse(`${origin}${route}`, {
      port: chrome.port, output: "json", logLevel: "error",
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
    });
    const { categories, audits } = result.lhr;
    const score = (id) => Math.round((categories[id]?.score ?? 0) * 100);
    rows.push({
      route,
      performance: score("performance"),
      accessibility: score("accessibility"),
      bestPractices: score("best-practices"),
      seo: score("seo"),
      lcpMs: Math.round(audits["largest-contentful-paint"]?.numericValue ?? 0),
      cls: Number((audits["cumulative-layout-shift"]?.numericValue ?? 0).toFixed(3)),
      tbtMs: Math.round(audits["total-blocking-time"]?.numericValue ?? 0),
      lcpElement: audits["largest-contentful-paint-element"]?.details?.items?.[0]?.node?.snippet ?? "",
    });
  }
} finally {
  await chrome.kill();
}

const header = "| Route | Perf | A11y | Best practices | SEO | LCP (ms) | CLS | TBT (ms) |";
const lines = rows.map((row) => `| ${row.route} | ${row.performance} | ${row.accessibility} | ${row.bestPractices} | ${row.seo} | ${row.lcpMs} | ${row.cls} | ${row.tbtMs} |`);
console.log([header, "| --- | --- | --- | --- | --- | --- | --- | --- |", ...lines].join("\n"));

const out = path.resolve(here, "..", "..", "..", "report", "70-current-state-audit", "assets", "phase-7b");
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, "lighthouse.json"), JSON.stringify(rows, null, 2) + "\n");
