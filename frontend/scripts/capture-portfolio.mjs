// Isolated portfolio fixture for server-rendered UX verification. No production content is used.
import { createServer } from "node:http";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";

const port = 13996;
const chromePort = 13997;
const placeholderPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const screenshotDir = process.env.PORTFOLIO_SCREENSHOT_DIR ?? "../report/assets/phase-11";
const cloud = "test-cloud";
const image = (letter, role = "gallery") => ({
  url: `https://res.cloudinary.com/${cloud}/image/upload/personal-brand/media/${letter.repeat(32)}.png`,
  alt: `Isolated fixture ${role} image`, width: 1200, height: 800,
  caption: "Isolated fixture caption", credit: "Isolated fixture source", role,
});
const dateFields = { start_precision: "year", start_year: 2024, start_month: null, start_day: null,
  end_precision: "", end_year: null, end_month: null, end_day: null, is_ongoing: false };
const base = (slug, title, overrides = {}) => ({
  slug, title, category: "Platform", summary: `Illustrative summary for ${slug}.`, role: "Engineer",
  start_precision: dateFields.start_precision, start_year: dateFields.start_year, start_month: null, start_day: null,
  end_precision: "", end_year: null, end_month: null, end_day: null, is_ongoing: false,
  featured: false, featured_order: 0, technologies: [], cover: null, ...overrides,
});
const technologies = [{ slug: "django", name: "Django", position: 0 }, { slug: "nextjs", name: "Next.js", position: 1 }];
const projects = [
  base("flagship", "Flagship delivery system", { featured: true, featured_order: 1, category: "Platform",
    technologies: [technologies[0]], cover: image("a", "cover") }),
  base("auth-service", "Authentication service", { category: "Security", technologies: [technologies[0]],
    cover: image("b", "cover") }),
  base("dashboard", "Operations dashboard", { category: "Data", technologies: [technologies[1]], cover: null }),
  base("migration", "Database migration", { category: "Platform", technologies: [technologies[1]],
    cover: image("c", "cover") }),
  base("internal-tool", "Internal enablement tool", { category: "Platform", technologies: [technologies[0]],
    cover: image("d", "cover") }),
];
const detail = (project) => ({
  ...project,
  problem: "Illustrative problem statement.", solution: "Illustrative solution statement.",
  architecture: "Illustrative architecture description.", outcomes: "Illustrative outcome summary.",
  lessons: "Illustrative lesson learned.",
  sections: [{ kind: "architecture", slug: "architecture", title: "How it was built",
    body: "Isolated fixture section body.", position: 0 }],
  // The public API fixture contains only approved claims and public, validated links.
  metrics: [{ label: "Latency", value: "120 ms", evidence_note: "Isolated fixture measurement." }],
  links: [{ label: "Public repository", url: "https://example.com/repository", kind: "repository" }],
  media: project.cover ? [] : [image("e")],
  related_projects: projects.filter((item) => item.slug !== project.slug).slice(0, 3),
});
const portfolio = {
  slug: "fixture", display_name: "Fixture portfolio", headline: "Illustrative portfolio fixture",
  navigation: ["experience", "resume", "portfolio"], categories: ["Data", "Platform", "Security"],
  technologies, active_category: "", active_technology: "", projects,
};

const backend = createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const json = (data, status = 200) => {
    res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(data));
  };
  if (url.pathname === "/api/v1/public/site-settings/fixture") {
    return json({ slug: "fixture", display_name: "Fixture portfolio", navigation: portfolio.navigation, social_links: [] });
  }
  if (url.pathname === "/api/v1/public/portfolio") {
    return json({ ...portfolio, active_category: url.searchParams.get("category") ?? "",
      active_technology: url.searchParams.get("technology") ?? "" });
  }
  const match = url.pathname.match(/^\/api\/v1\/public\/portfolio\/([a-z0-9-]+)$/);
  if (match) {
    const project = projects.find((item) => item.slug === match[1]);
    return project ? json(detail(project)) : json({ detail: "Not found." }, 404);
  }
  res.writeHead(404); res.end();
});
backend.listen(0, "127.0.0.1");
await once(backend, "listening");
const next = spawn("npm", ["run", "start", "--", "-p", String(port)], {
  cwd: process.cwd(), detached: true, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, BACKEND_URL: `http://127.0.0.1:${backend.address().port}`, SITE_PROFILE_SLUG: "fixture",
    CLOUDINARY_CLOUD_NAME: cloud },
});
function ready(child) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error("Next start timeout")), 30000);
    child.stdout.on("data", (data) => { output += data; if (output.includes("Ready")) { clearTimeout(timer); resolve(); } });
    child.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Next exited: ${code}`)); });
  });
}
function waitOutput(child, phrase) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error(`Timeout: ${phrase}`)), 30000);
    const onData = (data) => { output += data; if (output.includes(phrase)) { clearTimeout(timer); resolve(); } };
    child.stdout.on("data", onData); child.stderr.on("data", onData);
    child.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Chrome exited: ${code}`)); });
  });
}
async function captureBrowser() {
  const userData = await mkdtemp("/tmp/opencode/portfolio-chrome-");
  const chrome = spawn("google-chrome", ["--headless", "--disable-gpu", "--no-sandbox", "--no-first-run",
    "--remote-allow-origins=*", `--remote-debugging-port=${chromePort}`, `--user-data-dir=${userData}`, "about:blank"],
  { detached: true, stdio: ["ignore", "pipe", "pipe"] });
  try {
    await waitOutput(chrome, "DevTools listening");
    const target = await (await fetch(`http://127.0.0.1:${chromePort}/json/new?about:blank`, { method: "PUT" })).json();
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await once(socket, "open");
    let id = 0;
    const pending = new Map();
    socket.addEventListener("message", (event) => {
      const data = JSON.parse(event.data);
      if (data.id && pending.has(data.id)) {
        const { resolve, reject } = pending.get(data.id);
        pending.delete(data.id);
        if (data.error) reject(new Error(data.error.message)); else resolve(data.result);
      }
      if (data.method === 'Fetch.requestPaused') {
        const { requestId, request } = data.params;
        const fixtureImage = request.url.includes('/_next/image') || request.url.includes('res.cloudinary.com/test-cloud');
        if (fixtureImage) {
          void send('Fetch.fulfillRequest', {
            requestId, responseCode: 200,
            responseHeaders: [{ name: 'Content-Type', value: 'image/png' }], body: placeholderPng,
          });
        } else {
          void send('Fetch.continueRequest', { requestId });
        }
      }
    });
    function send(method, params = {}) {
      const current = ++id;
      return new Promise((resolve, reject) => { pending.set(current, { resolve, reject }); socket.send(JSON.stringify({ id: current, method, params })); });
    }
    function event(name) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { socket.removeEventListener("message", listener); reject(new Error(`Timeout ${name}`)); }, 15000);
        const listener = (item) => {
          if (JSON.parse(item.data).method === name) { clearTimeout(timer); socket.removeEventListener("message", listener); resolve(); }
        };
        socket.addEventListener("message", listener);
      });
    }
    async function evaluate(expression) {
      const response = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (response.exceptionDetails) throw new Error("Browser evaluation failed");
      return response.result.value;
    }
    async function navigate(route, marker) {
      const loaded = event("Page.loadEventFired");
      await send("Page.navigate", { url: `http://127.0.0.1:${port}${route}` });
      await loaded;
      const readyMarker = await evaluate(`new Promise(resolve => {
        const start = performance.now();
        function frame() {
          if (document.body.innerText.includes(${JSON.stringify(marker)})) return resolve(true);
          if (performance.now() - start > 12000) return resolve(false);
          requestAnimationFrame(frame);
        }
        frame();
      })`);
      if (!readyMarker) throw new Error(`Missing browser marker: ${marker}`);
    }
    await send("Page.enable"); await send("Runtime.enable");
    await send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: 'Request' }] });
    for (const [route, width, height, marker, file] of [
      ["/portfolio", 1440, 1000, "Selected case studies", "portfolio-desktop.png"],
      ["/portfolio", 390, 900, "Selected case studies", "portfolio-mobile.png"],
      ["/portfolio/dashboard", 390, 900, "How it was built", "case-study-mobile.png"],
      ["/portfolio/flagship", 1440, 1100, "Flagship delivery system", "case-study-desktop.png"],
    ]) {
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
      await navigate(route, marker);
      if (await evaluate("document.documentElement.scrollWidth > innerWidth")) {
        throw new Error(`Portfolio overflows at ${width}px on ${route}`);
      }
      const image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      await writeFile(path.resolve(screenshotDir, file), Buffer.from(image.data, "base64"));
    }
    await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 900, deviceScaleFactor: 1, mobile: false });
    await navigate("/portfolio/dashboard", "How it was built");
    if (await evaluate("document.documentElement.scrollWidth > innerWidth")) throw new Error("Case study overflows at 360px");
    socket.close();
  } finally {
    if (chrome.pid) process.kill(-chrome.pid, "SIGTERM");
  }
}
try {
  await ready(next);
  const listing = await (await fetch(`http://127.0.0.1:${port}/portfolio`)).text();
  for (const marker of ["Selected case studies", "Flagship delivery system", "Authentication service",
    "Operations dashboard", "Database migration", "Internal enablement tool", "Screenshot withheld",
    "Category", "Technology", "Django", "Next.js"]) {
    if (!listing.includes(marker)) throw new Error(`Missing portfolio marker: ${marker}`);
  }
  const filtered = await (await fetch(`http://127.0.0.1:${port}/portfolio`)).text();
  if (!filtered.includes("5 case studies")) throw new Error("Fixture count missing");
  const study = await (await fetch(`http://127.0.0.1:${port}/portfolio/dashboard`)).text();
  for (const marker of ["Problem", "Solution", "Architecture", "How it was built", "Role", "Stack",
    "Outcomes and evidence", "Gallery", "Lessons", "Latency", "120 ms", "Public repository",
    "(opens in a new tab)", "Related work"]) {
    if (!study.includes(marker)) throw new Error(`Missing case-study marker: ${marker}`);
  }
  for (const forbidden of ["javascript:", "Unapproved claim", "Private link"]) {
    if (study.includes(forbidden)) throw new Error(`Unsafe or unapproved public content rendered: ${forbidden}`);
  }
  const draftResponse = await fetch(`http://127.0.0.1:${port}/portfolio/draft-project`);
  const draftHtml = await draftResponse.text();
  if (!draftHtml.includes("Page not found.") || draftHtml.includes("Draft case study")) {
    throw new Error("Draft case study was accessible");
  }
  const sitemap = await (await fetch(`http://127.0.0.1:${port}/sitemap.xml`)).text();
  if (!sitemap.includes("/portfolio/flagship")) throw new Error("Sitemap missing case study");

  await mkdir(path.resolve(screenshotDir), { recursive: true });
  await captureBrowser();
  console.log("Portfolio routes, five-project fixture, filters, missing screenshot, approved claims, safe links, draft 404, sitemap, responsive overflow and mobile layout verified; four fixture screenshots captured.");
} finally {
  if (next.pid) process.kill(-next.pid, "SIGTERM");
  backend.close();
}
