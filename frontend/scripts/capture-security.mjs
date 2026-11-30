// Local UI smoke test for Phase 27 security/recovery. Uses a fixture backend
// and isolated browser profile only; no production content or credentials.
import { createServer } from "node:http";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";

const port = 13991, chromePort = 13992;
const screenshotDir = process.env.SECURITY_SCREENSHOT_DIR ?? "../report/assets/phase-27";
const secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
const codes = ["AAAA-BBBB-CCCC", "DDDD-EEEE-FFFF", "1111-2222-3333", "4444-5555-6666", "7777-8888-9999",
  "AAAA-1111-BBBB", "CCCC-2222-DDDD", "EEEE-3333-FFFF", "0123-4567-89AB", "CDEF-0123-ABCD"];
let state = {
  two_factor_enabled: false,
  pending_two_factor: false,
  recovery_codes_remaining: 0,
  sessions: [
    { id: "11111111-1111-4111-8111-111111111111", created_at: "2026-01-01T00:00:00Z", expires_at: "2026-01-08T00:00:00Z", current: true },
    { id: "22222222-2222-4222-8222-222222222222", created_at: "2026-01-02T00:00:00Z", expires_at: "2026-01-09T00:00:00Z", current: false },
  ],
};

const backend = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  function json(data, status = 200) { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); }
  if (req.headers.authorization !== "Bearer isolated-session") return json({ error: "unauthorized" }, 403);
  if (url.pathname === "/api/v1/admin/auth/me") return json({ username: "isolated-owner" });
  if (url.pathname === "/api/v1/admin/auth/logout") { res.writeHead(204); res.end(); return; }
  if (url.pathname === "/api/v1/admin/auth/security" && req.method === "GET") return json(state);
  if (url.pathname.startsWith("/api/v1/admin/auth/two-factor/") ||
      url.pathname === "/api/v1/admin/auth/sessions/revoke") {
    const chunks = [];
    for await (const part of req) chunks.push(part);
    const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
    if (url.pathname.endsWith("/setup")) {
      state = { ...state, pending_two_factor: true, recovery_codes_remaining: codes.length };
      return json({ secret, otpauth_uri: `otpauth://totp/Firmware%20Studio%3Aisolated-owner?secret=${secret}`, recovery_codes: codes });
    }
    if (url.pathname.endsWith("/enable")) {
      state = { ...state, pending_two_factor: false, two_factor_enabled: true };
      res.writeHead(204); res.end(); return;
    }
    if (url.pathname.endsWith("/recovery-codes")) return json({ recovery_codes: codes });
    if (url.pathname.endsWith("/disable")) {
      state = { ...state, two_factor_enabled: false, pending_two_factor: false, recovery_codes_remaining: 0 };
      res.writeHead(204); res.end(); return;
    }
    if (url.pathname.endsWith("/revoke")) {
      state = { ...state, sessions: state.sessions.filter((session) => session.id !== body.session_id) };
      res.writeHead(204); res.end(); return;
    }
  }
  res.writeHead(404); res.end();
});
backend.listen(0, "127.0.0.1");
await once(backend, "listening");
await mkdir(path.resolve(screenshotDir), { recursive: true });

const next = spawn("npm", ["run", "start", "--", "-p", String(port)], {
  cwd: process.cwd(), detached: true, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, BACKEND_URL: `http://127.0.0.1:${backend.address().port}`,
         INTERNAL_AUTH_SECRET: "isolated-mock-only", NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${port}` },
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
  const profile = await mkdtemp("/tmp/opencode/security-chrome-");
  chrome = spawn("google-chrome", ["--headless", "--disable-gpu", "--no-sandbox", "--no-first-run", "--remote-allow-origins=*",
    `--remote-debugging-port=${chromePort}`, `--user-data-dir=${profile}`, "about:blank"],
    { detached: true, stdio: ["ignore", "pipe", "pipe"] });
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
  async function shot(name) {
    const image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    await writeFile(path.resolve(screenshotDir, name), Buffer.from(image.data, "base64"));
  }

  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await navigate("/admin");
  await waitFor("document.body.innerText.includes('Authenticator code or recovery code')", "login second-factor field");
  await shot("login-second-factor.png");

  await send("Network.setCookie", { name: "admin_access", value: "isolated-session", url: `http://127.0.0.1:${port}`, httpOnly: true });
  await navigate("/admin/security");
  await waitFor("document.body.innerText.includes('Security and recovery')", "security page");
  await waitFor("document.body.innerText.includes('Status: Not enabled')", "initial 2FA status");
  await shot("security-disabled.png");

  await evaluate(`(() => { const input = document.querySelector('input[name="password"]');
    input.value = 'fixture-password'; input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Create setup key').click(); true");
  await waitFor("document.body.innerText.includes('Save these recovery codes now.')", "one-time provisioning");
  await waitFor("document.body.innerText.includes('Status: Setup pending')", "pending status");

  await evaluate(`(() => { const input = document.querySelector('input[name="code"]');
    input.value = '123456'; input.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Enable two-factor').click(); true");
  await waitFor("document.body.innerText.includes('Status: Enabled')", "enabled status");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Revoke' && !b.disabled).click(); true");
  await waitFor("document.body.innerText.includes('22222222') === false", "session revoke");
  await shot("security-enabled.png");

  for (const width of [360, 390, 768, 1024, 1440]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    if (await evaluate("document.documentElement.scrollWidth > innerWidth")) throw new Error(`Overflow at ${width}`);
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
  await shot("security-mobile.png");

  if (await evaluate("localStorage.length !== 0 || sessionStorage.length !== 0")) throw new Error("Browser storage used");
  const response = await fetch(`http://127.0.0.1:${port}/admin/security`);
  const csp = response.headers.get("content-security-policy") ?? "";
  if (!csp.includes("res.cloudinary.com") || !csp.includes("youtube-nocookie.com")) throw new Error("CSP missing provider allowlist");
  if (!(response.headers.get("x-robots-tag") ?? "").includes("noindex")) throw new Error("Admin noindex header missing");
  if (!(response.headers.get("cache-control") ?? "").includes("no-store")) throw new Error("Admin no-store header missing");
  console.log("Security/recovery UI, session revocation, responsive widths, no browser storage, CSP and private headers: passed.");
  socket.close();
} finally {
  if (chrome?.pid) process.kill(-chrome.pid, "SIGTERM");
  if (next.pid) process.kill(-next.pid, "SIGTERM");
  backend.close();
}
