// Isolated screenshot/keyboard smoke test. Mock auth is used only in this local process.
import { createServer } from "node:http";
import { mkdtemp, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { once } from "node:events";

const frontendPort = 13961;
const chromePort = 13962;
const mock = createServer((req, res) => {
  if (req.url === "/api/v1/public/site-settings/isolated") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ slug: "isolated", display_name: "Test identity", headline: "", show_social_links: false, media: [] }));
  } else if (req.url === "/api/v1/admin/auth/me" && req.headers.authorization === "Bearer isolated-session") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ username: "isolated-test" }));
  } else {
    res.writeHead(403);
    res.end();
  }
});
mock.listen(0, "127.0.0.1");
await once(mock, "listening");
const next = spawn("npm", ["run", "start", "--", "-p", String(frontendPort)], {
  cwd: process.cwd(), detached: true,
  env: { ...process.env, BACKEND_URL: `http://127.0.0.1:${mock.address().port}`, INTERNAL_AUTH_SECRET: "isolated-mock-only" },
  stdio: ["ignore", "pipe", "pipe"],
});

function waitForOutput(process, phrase) {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${phrase}`)), 30000);
    const onData = (chunk) => {
      buffer += chunk.toString();
      if (buffer.includes(phrase)) { clearTimeout(timer); resolve(); }
    };
    process.stdout?.on("data", onData);
    process.stderr?.on("data", onData);
    process.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Process exited: ${code}`)); });
  });
}

let chrome;
try {
  await waitForOutput(next, "Ready");
  const settingsResponse = await fetch(`http://127.0.0.1:${frontendPort}/api/site-settings/isolated`);
  if (!settingsResponse.ok || (await settingsResponse.json()).slug !== "isolated" ||
      !settingsResponse.headers.get("cache-control")?.includes("no-store")) {
    throw new Error("Public site settings BFF test failed");
  }
  const profile = await mkdtemp("/tmp/opencode/design-chrome-");
  chrome = spawn("google-chrome", [
    "--headless", "--disable-gpu", "--no-sandbox", "--no-first-run", "--remote-allow-origins=*",
    `--remote-debugging-port=${chromePort}`, `--user-data-dir=${profile}`, "about:blank",
  ], { detached: true, stdio: ["ignore", "pipe", "pipe"] });
  await waitForOutput(chrome, "DevTools listening");
  const target = await (await fetch(`http://127.0.0.1:${chromePort}/json/new?about:blank`, { method: "PUT" })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await once(socket, "open");
  let nextId = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
    }
  });
  function send(method, params = {}) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  function waitForEvent(method) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { socket.removeEventListener("message", listener); reject(new Error(`Timed out: ${method}`)); }, 15000);
      const listener = (event) => {
        if (JSON.parse(event.data).method === method) {
          clearTimeout(timer);
          socket.removeEventListener("message", listener);
          resolve();
        }
      };
      socket.addEventListener("message", listener);
    });
  }
  await send("Page.enable");
  await send("Network.enable");
  await send("Runtime.enable");
  await send("Network.setCookie", { name: "admin_access", value: "isolated-session", url: `http://127.0.0.1:${frontendPort}`, httpOnly: true });
  async function evaluate(expression) {
    const result = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error("Browser evaluation failed");
    return result.result.value;
  }
  async function render(width, theme, reduced, name) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    await send("Emulation.setEmulatedMedia", { features: [
      { name: "prefers-color-scheme", value: theme },
      { name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" },
    ] });
    const loaded = waitForEvent("Page.loadEventFired");
    await send("Page.navigate", { url: `http://127.0.0.1:${frontendPort}/admin/design-system` });
    await loaded;
    const ready = await evaluate(`new Promise(resolve => {
      const check = () => { if (document.body && document.body.innerText.includes("A composed visual language.")) { observer.disconnect(); resolve(true); } };
      const observer = new MutationObserver(check);
      observer.observe(document.documentElement, { childList: true, subtree: true });
      check(); setTimeout(() => { observer.disconnect(); resolve(false); }, 15000);
    })`);
    if (!ready) throw new Error("Protected showcase failed to render");
    await evaluate("document.fonts.ready.then(() => true)");
    const visible = await evaluate(`new Promise(resolve => {
      const start = performance.now();
      function frame() {
        const element = document.querySelector('main > div');
        if (element && Number(getComputedStyle(element).opacity) > 0.99) return resolve(true);
        if (performance.now() - start > 5000) return resolve(false);
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    })`);
    if (!visible) throw new Error("Showcase animation did not settle");
    const overflow = await evaluate("document.documentElement.scrollWidth > window.innerWidth");
    if (overflow) throw new Error(`Horizontal overflow at ${width}px`);
    const screenshot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    await writeFile(path.resolve("../report/assets/phase-06", name), Buffer.from(screenshot.data, "base64"));
  }
  for (const width of [360, 390, 768, 1024, 1440]) await render(width, "light", false, `showcase-${width}.png`);
  await render(390, "dark", false, "showcase-dark-390.png");
  await render(390, "light", true, "showcase-reduced-motion-390.png");
  const reducedWorks = await evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches && parseFloat(getComputedStyle(document.querySelector('.ds-skeleton')).animationDuration) < 0.001");
  if (!reducedWorks) throw new Error("Reduced-motion fallback failed");
  await evaluate("document.querySelector('[role=tab]').focus(); true");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  const tabsWork = await evaluate("document.querySelectorAll('[role=tab]')[1].getAttribute('aria-selected') === 'true' && document.activeElement === document.querySelectorAll('[role=tab]')[1]");
  if (!tabsWork) throw new Error("Tab keyboard navigation failed");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Open dialog').focus(); true");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  if (!await evaluate("document.querySelector('dialog')?.open === true")) throw new Error("Dialog did not open");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  if (!await evaluate("document.querySelector('dialog')?.open === false")) throw new Error("Dialog did not close");
  console.log("Public settings BFF, seven screenshots, overflow, reduced motion, keyboard tabs and dialog: passed.");
  socket.close();
} finally {
  if (chrome?.pid) process.kill(-chrome.pid, "SIGTERM");
  if (next.pid) process.kill(-next.pid, "SIGTERM");
  mock.close();
}
