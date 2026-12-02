// Local UI smoke test with an isolated fixture API; no production content is used.
import { createServer } from "node:http";
import { mkdtemp, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";

const port = 13981, chromePort = 13982;
const screenshotDir = process.env.STUDIO_SCREENSHOT_DIR ?? "../report/assets/phase-08";
let offline = false;
let profiles = [{ id: 1, slug: "fixture", display_name: "Fixture profile", headline: "", bio: "", status: "draft", approved: false, publish_at: null, revision: 1, updated_at: "2026-01-01T00:00:00Z" }];
const sections = [];
const careerItems = { organizations: [], education: [], experiences: [], "skill-groups": [], skills: [], credentials: [] };
const backend = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (offline) { res.writeHead(503); res.end(); return; }
  if (req.headers.authorization !== "Bearer isolated-session") { res.writeHead(403); res.end(); return; }
  function json(data, status = 200) { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); }
  async function body() { const chunks = []; for await (const part of req) chunks.push(part); return JSON.parse(Buffer.concat(chunks).toString()); }
  if (url.pathname === "/api/v1/admin/auth/me") return json({ username: "isolated-admin" });
  if (url.pathname === "/api/v1/admin/auth/logout") { res.writeHead(204); res.end(); return; }
  if (url.pathname === "/api/v1/admin/overview") return json({
    counts: { profiles: { draft: profiles.length, published: 0, archived: 0 }, settings: { draft: 0, published: 0, archived: 0 }, social_links: { draft: 0, published: 0, archived: 0 } },
    media_count: 0, recent_profiles: profiles, activity: [],
  });
  if (/^\/api\/v1\/admin\/profiles\/\d+\/settings$/.test(url.pathname)) {
    return json({ exists: false, revision: null, status: "draft", approved: false, publish_at: null, show_social_links: true, show_resume: false, contact_email: '', show_contact_email: false, whatsapp_number: '', show_whatsapp: false, location: '', show_location: false });
  }
  if (url.pathname === "/api/v1/admin/identity") {
    if (req.method === "POST") {
      const created = { id: 1, revision: 1, ...await body() };
      sections.push(created); return json(created, 201);
    }
    return json({ results: sections });
  }
  const career = url.pathname.match(/^\/api\/v1\/admin\/career\/([a-z-]+)$/);
  if (career && career[1] in careerItems) {
    if (req.method === "POST") {
      const input = await body();
      const created = { id: careerItems[career[1]].length + 1, revision: 1, publish_at: null,
        attached_media_id: null, overlapping_ids: [], ...input };
      careerItems[career[1]].push(created); return json(created, 201);
    }
    return json({ results: careerItems[career[1]] });
  }
  if (url.pathname === "/api/v1/admin/profiles") {
    if (req.method === "POST") {
      const input = await body();
      const created = { id: 2, ...input, headline: "", bio: "", status: "draft", approved: false, publish_at: null, revision: 1, updated_at: "2026-01-01T00:00:00Z" };
      profiles.push(created); return json(created, 201);
    }
    return json({ count: profiles.length, page: 1, page_size: 20, results: profiles });
  }
  const match = url.pathname.match(/^\/api\/v1\/admin\/profiles\/(\d+)$/);
  if (match) {
    const item = profiles.find((profile) => profile.id === Number(match[1]));
    if (!item) { res.writeHead(404); res.end(); return; }
    if (req.method === "PATCH") {
      const input = await body();
      if (input.expected_revision !== item.revision) { res.writeHead(409); res.end(); return; }
      Object.assign(item, input, { revision: item.revision + 1 });
    }
    return json(item);
  }
  res.writeHead(404); res.end();
});
backend.listen(0, "127.0.0.1");
await once(backend, "listening");
const next = spawn("npm", ["run", "start", "--", "-p", String(port)], {
  cwd: process.cwd(), detached: true, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, BACKEND_URL: `http://127.0.0.1:${backend.address().port}`, INTERNAL_AUTH_SECRET: "isolated-mock-only", NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${port}` },
});
function waitOutput(child, phrase) {
  return new Promise((resolve, reject) => {
    let text = "";
    const timer = setTimeout(() => reject(new Error(`Timeout: ${phrase}`)), 30000);
    const onData = (data) => { text += data; if (text.includes(phrase)) { clearTimeout(timer); resolve(); } };
    child.stdout.on("data", onData); child.stderr.on("data", onData);
    child.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Process exited: ${code}`)); });
  });
}
let chrome;
try {
  await waitOutput(next, "Ready");
  const profile = await mkdtemp("/tmp/opencode/studio-chrome-");
  chrome = spawn("google-chrome", ["--headless", "--disable-gpu", "--no-sandbox", "--no-first-run", "--remote-allow-origins=*", `--remote-debugging-port=${chromePort}`, `--user-data-dir=${profile}`, "about:blank"],
    { detached: true, stdio: ["ignore", "pipe", "pipe"] });
  await waitOutput(chrome, "DevTools listening");
  const target = await (await fetch(`http://127.0.0.1:${chromePort}/json/new?about:blank`, { method: "PUT" })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await once(socket, "open");
  let id = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const data = JSON.parse(event.data);
    if (data.id && pending.has(data.id)) { const { resolve, reject } = pending.get(data.id); pending.delete(data.id); if (data.error) reject(new Error(data.error.message)); else resolve(data.result); }
  });
  function send(method, params = {}) {
    const current = ++id;
    return new Promise((resolve, reject) => { pending.set(current, { resolve, reject }); socket.send(JSON.stringify({ id: current, method, params })); });
  }
  function event(name) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { socket.removeEventListener("message", listener); reject(new Error(`Timeout ${name}`)); }, 15000);
      const listener = (item) => { if (JSON.parse(item.data).method === name) { clearTimeout(timer); socket.removeEventListener("message", listener); resolve(); } };
      socket.addEventListener("message", listener);
    });
  }
  async function evaluate(expression) {
    const response = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (response.exceptionDetails) throw new Error("Browser evaluation failed");
    return response.result.value;
  }
  async function navigate(url) {
    const loaded = event("Page.loadEventFired");
    await send("Page.navigate", { url: `http://127.0.0.1:${port}${url}` }); await loaded;
  }
  async function waitFor(expression, label) {
    const ok = await evaluate(`new Promise(resolve => {
      const start = performance.now();
      function frame() { if (${expression}) return resolve(true); if (performance.now() - start > 12000) return resolve(false); requestAnimationFrame(frame); }
      frame();
    })`);
    if (!ok) throw new Error(`Missing ${label}`);
  }
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
  await navigate("/admin/dashboard");
  await waitFor("location.pathname === '/admin'", "unauthenticated redirect");
  await send("Network.setCookie", { name: "admin_access", value: "isolated-session", url: `http://127.0.0.1:${port}`, httpOnly: true });
  await navigate("/admin/dashboard");
  await waitFor("document.body.innerText.includes('Recent activity')", "overview");
  for (const width of [360, 390, 768, 1024, 1440]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    if (await evaluate("document.documentElement.scrollWidth > innerWidth")) throw new Error(`Overflow at ${width}`);
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
  let image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  await writeFile(path.resolve(screenshotDir, "studio-mobile.png"), Buffer.from(image.data, "base64"));
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  await writeFile(path.resolve(screenshotDir, "studio-desktop.png"), Buffer.from(image.data, "base64"));
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
  await evaluate("document.querySelector('.studio-mobile summary').focus(); true");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  if (!await evaluate("document.querySelector('.studio-mobile').open")) throw new Error("Mobile navigation did not open");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  if (!await evaluate("!document.querySelector('.studio-mobile').open && document.activeElement === document.querySelector('.studio-mobile summary')")) throw new Error("Mobile focus was not restored");
  await evaluate("document.querySelector('.studio-mobile summary').click(); true");
  await evaluate("Array.from(document.querySelectorAll('.studio-mobile-panel a')).find(a => a.textContent === 'Profiles').click(); true");
  await waitFor("document.body.innerText.includes('Create and maintain site profiles.')", "mobile profiles navigation");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'New profile').click(); true");
  await evaluate(`(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const [id, value] of [['profile-name','Second fixture'],['profile-slug','second-fixture']]) {
      const input = document.getElementById(id); set.call(input, value); input.dispatchEvent(new Event('input', {bubbles:true}));
    } return true; })()`);
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Create draft').click(); true");
  await waitFor("document.body.innerText.includes('Second fixture')", "profile creation");
  await evaluate("Array.from(document.querySelectorAll('a')).find(a => a.textContent === 'Second fixture').click(); true");
  await waitFor("document.getElementById('edit-headline') !== null", "profile detail");
  await evaluate(`(() => { const el = document.getElementById('edit-headline'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'Updated fixture'); el.dispatchEvent(new Event('input', {bubbles:true})); return true; })()`);
  await waitFor("document.body.innerText.includes('Unsaved changes')", "dirty state");
  await evaluate("new Promise(resolve => requestAnimationFrame(() => resolve(true)))");
  const warning = event("Page.javascriptDialogOpening");
  const attemptLeave = evaluate("document.querySelector('a[href=\"/admin/profiles\"]').click(); true");
  await warning;
  await send("Page.handleJavaScriptDialog", { accept: false });
  await attemptLeave;
  if (await evaluate("!location.pathname.endsWith('/2')")) throw new Error("Unsaved navigation guard failed");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Save changes').click(); true");
  await waitFor("document.body.innerText.includes('Profile saved.')", "profile save");
  await evaluate("Array.from(document.querySelectorAll('a')).find(a => a.textContent === 'Manage identity').click(); true");
  await waitFor("document.getElementById('identity-title') !== null", "identity editor");
  await evaluate(`(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const [id, value] of [['identity-title','Fixture chapter'],['identity-slug','fixture-chapter']]) {
      const input = document.getElementById(id); set.call(input, value); input.dispatchEvent(new Event('input', {bubbles:true}));
    } return true; })()`);
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Save section').click(); true");
  await waitFor("document.body.innerText.includes('Identity section saved.')", "identity section save");
  if (!sections[0]?.is_private) throw new Error("Identity section did not default to private");
  if (await evaluate("document.documentElement.scrollWidth > innerWidth")) throw new Error("Identity editor overflows on mobile");
  image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  await writeFile(path.resolve(screenshotDir, "studio-identity-mobile.png"), Buffer.from(image.data, "base64"));
  await navigate("/admin/profiles/1/career");
  await waitFor("document.body.innerText.includes('Career, education and skills')", "career editor");
  await evaluate("Array.from(document.querySelectorAll('[role=tab]')).find(b => b.textContent === 'Experience').click(); true");
  await waitFor("document.getElementById('career-role') !== null", "experience form");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'New entry').click(); true");
  await evaluate(`(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    for (const [id, value] of [['career-role','Fixture role'],['career-slug','fixture-role']]) {
      const input = document.getElementById(id); set.call(input, value); input.dispatchEvent(new Event('input', {bubbles:true}));
    } return true; })()`);
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Save entry').click(); true");
  await waitFor("document.body.innerText.includes('Career content saved.')", "career save");
  if (!careerItems.experiences[0] || careerItems.experiences[0].status !== "draft") throw new Error("Career entry did not default to private draft");
  if (await evaluate("document.documentElement.scrollWidth > innerWidth")) throw new Error("Career editor overflows on mobile");
  image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  await writeFile(path.resolve(screenshotDir, "studio-career-mobile.png"), Buffer.from(image.data, "base64"));
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  if (await evaluate("document.documentElement.scrollWidth > innerWidth")) throw new Error("Career editor overflows on desktop");
  image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  await writeFile(path.resolve(screenshotDir, "studio-career-desktop.png"), Buffer.from(image.data, "base64"));
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
  offline = true;
  await navigate("/admin/dashboard");
  await waitFor("document.body.innerText.includes('Unable to verify your session') || document.body.innerText.includes('Unable to load the overview')", "network failure");
  offline = false;
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Retry').click(); true");
  await waitFor("document.body.innerText.includes('Recent activity')", "network recovery");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Sign out').click(); true");
  await waitFor("location.pathname === '/admin'", "logout");
  console.log("Unauthenticated redirect, mobile profile and private identity/career editing, unsaved guard, network recovery and logout passed.");
  socket.close();
} finally {
  if (chrome?.pid) process.kill(-chrome.pid, "SIGTERM");
  if (next.pid) process.kill(-next.pid, "SIGTERM");
  backend.close();
}
