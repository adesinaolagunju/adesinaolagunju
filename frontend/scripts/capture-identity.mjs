// Isolated published-identity fixture for server-rendered UX verification.
import { createServer } from "node:http";
import { mkdtemp } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";

const port = 13991;
const section = (kind, slug, title, year = null, month = null, day = null, date_precision = "") =>
  ({ kind, slug, title, body: "Illustrative test content.", position: 0, year, month, day, date_precision });
const backend = createServer((req, res) => {
  let data;
  if (req.url === "/api/v1/public/site-settings/fixture") {
    data = { slug: "fixture", display_name: "Example identity", navigation: ["about"], social_links: [] };
  } else if (req.url === "/api/v1/public/identity/fixture") {
    data = { display_name: "Example identity", headline: "An illustrative headline", bio: "An illustrative biography.", portrait: null,
      sections: [section("chapter", "first", "First chapter"), section("chapter", "second", "Second chapter"),
        section("milestone", "year", "Year milestone", 2001, null, null, "year"),
        section("milestone", "month", "Month milestone", 2001, 3, null, "month"),
        section("milestone", "day", "Day milestone", 2001, 3, 9, "day"),
        section("mission", "mission", "Mission"), section("vision", "vision", "Vision")] };
  } else { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify(data));
});
backend.listen(0, "127.0.0.1");
await once(backend, "listening");
const next = spawn("npm", ["run", "start", "--", "-p", String(port)], {
  cwd: process.cwd(), detached: true, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, BACKEND_URL: `http://127.0.0.1:${backend.address().port}`, SITE_PROFILE_SLUG: "fixture" },
});
function ready(child) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error("Next start timeout")), 30000);
    child.stdout.on("data", (data) => { output += data; if (output.includes("Ready")) { clearTimeout(timer); resolve(); } });
    child.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Next exited: ${code}`)); });
  });
}
try {
  await ready(next);
  const story = await (await fetch(`http://127.0.0.1:${port}/my-story`)).text();
  if (!story.includes('chapter-first') || !story.includes('First chapter') || !story.includes('Second chapter')) throw new Error("Story anchors missing");
  const journey = await (await fetch(`http://127.0.0.1:${port}/journey`)).text();
  for (const marker of ["2001", "2001-03", "2001-03-09", "Year milestone", "Month milestone", "Day milestone"]) {
    if (!journey.includes(marker)) throw new Error(`Missing timeline marker: ${marker}`);
  }
  if (journey.indexOf("Year milestone") > journey.indexOf("Month milestone") || journey.indexOf("Month milestone") > journey.indexOf("Day milestone")) throw new Error("Timeline order invalid");
  for (const [route, size, file] of [["journey", "390,900", "journey-mobile.png"], ["my-story", "1440,900", "story-desktop.png"]]) {
    const userData = await mkdtemp("/tmp/opencode/identity-chrome-");
    const chrome = spawn("google-chrome", ["--headless", "--disable-gpu", "--no-sandbox", "--hide-scrollbars", "--no-first-run",
      `--user-data-dir=${userData}`, `--window-size=${size}`, `--screenshot=${path.resolve("../report/assets/phase-09", file)}`,
      `http://127.0.0.1:${port}/${route}`], { stdio: "ignore" });
    const [code] = await once(chrome, "exit");
    if (code !== 0) throw new Error(`Screenshot failed: ${route}`);
  }
  console.log("Server-rendered chapter anchors and partial-date timeline verified; two fixture screenshots captured.");
} finally {
  if (next.pid) process.kill(-next.pid, "SIGTERM");
  backend.close();
}
