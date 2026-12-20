// Lighthouse (mobile preset), three runs per route, the median reported. Targets from phase 7c: performance >= 85,
// total blocking time < 600 ms (the phase 7c targets; the report says whether each route meets them).
//
//   Local (the production build on 14200, the fixture on 14201, the image host on 14203):
//     node tests/e2e/lighthouse.mjs /  /work/fixture-project
//   A deployed preview (Vercel Deployment Protection: pass the bypass token):
//     node tests/e2e/lighthouse.mjs --base https://preview.example --bypass-token <token> / /about /insights
//
// Only the local run maps res.cloudinary.com to the test image host and accepts its self-signed certificate. A remote
// run uses the real network. Writes JSON to report/70-current-state-audit/assets/phase-9a/lighthouse-<host>.json,
// or to `--out <dir>` (phase R12).
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";
import { launch } from "chrome-launcher";
import lighthouse from "lighthouse";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const base = new URL(option("--base") ?? "http://127.0.0.1:14200");
const bypass = option("--bypass-token");
const local = ["127.0.0.1", "localhost"].includes(base.hostname);
const routes = args.filter((item, i) => !item.startsWith("--") && !(i > 0 && ["--base", "--bypass-token", "--out"].includes(args[i - 1])));
const paths = routes.length ? routes : ["/"];
const RUNS = 3;

const chromePath = process.env.CHROME_PATH ??
  path.join(homedir(), ".cache", "ms-playwright", "chromium-1255", "chrome-linux64", "chrome");
const chromeOrLauncher = existsSync(chromePath) ? chromePath : undefined;

/** The median of the values (the middle value for an odd count; the mean of the two middle values for an even count). */
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

const chromeFlags = ["--headless=new", "--no-sandbox"];
if (local) chromeFlags.push("--ignore-certificate-errors", "--host-resolver-rules=MAP res.cloudinary.com 127.0.0.1:14203");
const chrome = await launch({ chromePath: chromeOrLauncher, chromeFlags });
const extraHeaders = bypass ? { "x-vercel-protection-bypass": bypass } : undefined;

const rows = [];
try {
  for (const route of paths) {
    const url = new URL(route, base).href;
    const runs = [];
    for (let run = 0; run < RUNS; run += 1) {
      const result = await lighthouse(url, {
        port: chrome.port, output: "json", logLevel: "error",
        onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
        ...(extraHeaders ? { extraHeaders } : {}),
      });
      const { categories, audits } = result.lhr;
      runs.push({
        performance: Math.round((categories.performance?.score ?? 0) * 100),
        accessibility: Math.round((categories.accessibility?.score ?? 0) * 100),
        bestPractices: Math.round((categories["best-practices"]?.score ?? 0) * 100),
        seo: Math.round((categories.seo?.score ?? 0) * 100),
        lcpMs: Math.round(audits["largest-contentful-paint"]?.numericValue ?? 0),
        cls: audits["cumulative-layout-shift"]?.numericValue ?? 0,
        tbtMs: Math.round(audits["total-blocking-time"]?.numericValue ?? 0),
      });
    }
    const med = (key) => median(runs.map((run) => run[key]));
    rows.push({
      route, runs: RUNS,
      performance: med("performance"), accessibility: med("accessibility"), bestPractices: med("bestPractices"), seo: med("seo"),
      lcpMs: med("lcpMs"), cls: Number(med("cls").toFixed(3)), tbtMs: med("tbtMs"),
      meetsPerformanceTarget: med("performance") >= 85, meetsTbtTarget: med("tbtMs") < 600,
    });
  }
} finally {
  await chrome.kill();
}

const header = "| Route | Perf (median of 3) | A11y | Best practices | SEO | LCP (ms) | CLS | TBT (ms) | Perf >= 85 | TBT < 600 |";
const lines = rows.map((row) => `| ${row.route} | ${row.performance} | ${row.accessibility} | ${row.bestPractices} | ${row.seo} | ${row.lcpMs} | ${row.cls} | ${row.tbtMs} | ${row.meetsPerformanceTarget ? "yes" : "no"} | ${row.meetsTbtTarget ? "yes" : "no"} |`);
console.log([header, "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |", ...lines].join("\n"));

// Phase R12: `--out <dir>` chooses the folder (default: the phase 9a audit folder).
const out = option("--out") ? path.resolve(option("--out")) : path.resolve(here, "..", "..", "..", "report", "70-current-state-audit", "assets", "phase-9a");
mkdirSync(out, { recursive: true });
writeFileSync(path.join(out, `lighthouse-${base.hostname}.json`), JSON.stringify({ base: base.origin, rows }, null, 2) + "\n");
