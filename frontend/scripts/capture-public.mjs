// Isolated browser smoke test with a fixture backend; no production content or database.
import { createServer } from "node:http";
import { mkdtemp, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";

const port = 13971;
const chromePort = 13972;
let online = true;
const backend = createServer((req, res) => {
  if (!online) { res.writeHead(503); res.end(); return; }
  let data;
  if (req.url === "/api/v1/public/site-settings/fixture") {
    data = { slug: "fixture", display_name: "Example identity", navigation: ["about"],
      social_links: [{ label: "Example social", url: "https://example.com/" }] };
  } else if (req.url === "/api/v1/public/profiles/fixture") {
    data = { slug: "fixture", display_name: "Example identity", bio: "An illustrative biography." };
  } else if (req.url === "/api/v1/public/identity/fixture") {
    data = { display_name: "Example identity", headline: "", bio: "An illustrative biography.", portrait: null, sections: [] };
  } else { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
});
backend.listen(0, "127.0.0.1");
await once(backend, "listening");
const next = spawn("npm", ["run", "start", "--", "-p", String(port)], {
  cwd: process.cwd(), detached: true, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, BACKEND_URL: `http://127.0.0.1:${backend.address().port}`, SITE_PROFILE_SLUG: "fixture" },
});

function waitForOutput(child, phrase) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${phrase}`)), 30000);
    const listener = (data) => {
      output += data.toString();
      if (output.includes(phrase)) { clearTimeout(timer); resolve(); }
    };
    child.stdout.on("data", listener);
    child.stderr.on("data", listener);
    child.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Process exited: ${code}`)); });
  });
}

let chrome;
try {
  await waitForOutput(next, "Ready");
  const profile = await mkdtemp("/tmp/opencode/public-chrome-");
  chrome = spawn("google-chrome", [
    "--headless", "--disable-gpu", "--no-sandbox", "--no-first-run", "--remote-allow-origins=*",
    `--remote-debugging-port=${chromePort}`, `--user-data-dir=${profile}`, "about:blank",
  ], { detached: true, stdio: ["ignore", "pipe", "pipe"] });
  await waitForOutput(chrome, "DevTools listening");
  const target = await (await fetch(`http://127.0.0.1:${chromePort}/json/new?about:blank`, { method: "PUT" })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await once(socket, "open");
  let id = 0;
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
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error("Browser evaluation failed");
    return result.result.value;
  }
  async function navigate(url) {
    const loaded = event("Page.loadEventFired");
    await send("Page.navigate", { url: `http://127.0.0.1:${port}${url}` });
    await loaded;
  }
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setScriptExecutionDisabled", { value: true });
  await navigate("/");
  const noJs = await evaluate("document.body.innerText");
  if (!noJs.includes("Example identity") || !noJs.includes("About") || !noJs.includes("A space for what comes next.")) {
    console.log("Visible no-JS fixture text:", JSON.stringify(noJs));
    throw new Error("Published shell or content missing with JavaScript disabled");
  }
  await navigate("/about");
  if (!(await evaluate("document.body.innerText")).includes("An illustrative biography.")) throw new Error("Published About missing without JavaScript");
  await send("Emulation.setScriptExecutionDisabled", { value: false });
  await navigate("/");
  const ready = await evaluate(`new Promise(resolve => {
    const check = () => { if (document.querySelector('.public-mobile-nav summary')) { observer.disconnect(); resolve(true); } };
    const observer = new MutationObserver(check); observer.observe(document.documentElement, {childList:true,subtree:true});
    check(); setTimeout(() => { observer.disconnect(); resolve(false); }, 10000);
  })`);
  if (!ready) throw new Error("Navigation not rendered");
  await evaluate("document.fonts.ready.then(() => true)");
  for (const width of [360, 390, 768, 1024, 1440]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    if (await evaluate("document.documentElement.scrollWidth > innerWidth")) throw new Error(`Overflow at ${width}`);
    if (width === 390 || width === 1440) {
      const image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      await writeFile(path.resolve(`../report/assets/phase-07/public-${width}.png`), Buffer.from(image.data, "base64"));
    }
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
  await evaluate("document.querySelector('.public-mobile-nav summary').focus(); true");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  if (!await evaluate("document.querySelector('.public-mobile-nav').open")) throw new Error("Mobile menu did not open");
  const opened = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  await writeFile(path.resolve("../report/assets/phase-07/public-menu-390.png"), Buffer.from(opened.data, "base64"));
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  if (!await evaluate("!document.querySelector('.public-mobile-nav').open && document.activeElement === document.querySelector('.public-mobile-nav summary')")) throw new Error("Mobile menu did not restore focus");
  const previousTheme = await evaluate("getComputedStyle(document.documentElement).colorScheme");
  await evaluate("document.querySelector('.public-theme').click(); true");
  if (await evaluate("getComputedStyle(document.documentElement).colorScheme") === previousTheme) throw new Error("Theme toggle failed");
  const links = await evaluate("Array.from(document.querySelectorAll('a')).map(a => a.getAttribute('href'))");
  if (links.some((href) => href?.startsWith("/admin"))) throw new Error("Public admin link found");
  for (const href of new Set(links.filter((href) => href?.startsWith("/") && !href.startsWith("//")))) {
    const response = await fetch(`http://127.0.0.1:${port}${href}`);
    if (!response.ok) throw new Error(`Broken internal link: ${href}`);
  }
  const sitemap = await (await fetch(`http://127.0.0.1:${port}/sitemap.xml`)).text();
  if (!sitemap.includes("/about") || sitemap.includes("/admin") || sitemap.includes("/work")) throw new Error("Sitemap visibility failed");
  await navigate("/about");
  if (!(await evaluate("document.body.innerText")).includes("An illustrative biography.")) throw new Error("About content missing");
  if (!await evaluate("document.querySelector('a[aria-current=page]')?.getAttribute('href') === '/about'")) throw new Error("Active navigation missing");
  online = false;
  await navigate("/about");
  if (!(await evaluate("document.body.innerText")).includes("Try again")) throw new Error("Unavailable-state retry missing");
  console.log("Published HTML without JS, links, sitemap, theme, mobile keyboard/focus, active state, offline retry, and responsive widths passed.");
  socket.close();
} finally {
  if (chrome?.pid) process.kill(-chrome.pid, "SIGTERM");
  if (next.pid) process.kill(-next.pid, "SIGTERM");
  backend.close();
}
