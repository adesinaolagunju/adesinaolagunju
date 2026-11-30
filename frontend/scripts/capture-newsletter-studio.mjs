// Phase 20G browser evidence: real Django API + Next.js BFF + Chrome.
// No mocked backend responses are used. Run with the isolated fixture environment sourced.
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const nextPort = 14016;
const djangoPort = 14015;
const chromePort = 14017;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backendDir = path.resolve(root, "../backend");
const screenshotDir = process.env.NEWSLETTER_SCREENSHOT_DIR ?? path.resolve(root, "../report/assets/phase-20g");
const origin = `http://127.0.0.1:${nextPort}`;
const browserErrors = [];
const children = [];

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
function tracked(command, args, options) {
  const child = spawn(command, args, { ...options, detached: true });
  children.push(child);
  return child;
}
async function waitHttp(url, timeout = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      await fetch(url, { signal: AbortSignal.timeout(1500) });
      return;
    } catch { await sleep(250); }
  }
  throw new Error(`Service did not start: ${new URL(url).port}`);
}
function cleanup() {
  for (const child of children) {
    try { if (child.pid) process.kill(-child.pid, "SIGTERM"); }
    catch { try { child.kill("SIGTERM"); } catch { /* already stopped */ } }
  }
}

await mkdir(screenshotDir, { recursive: true });

const django = tracked("venv/bin/python", ["manage.py", "runserver", `127.0.0.1:${djangoPort}`, "--noreload"], {
  cwd: backendDir,
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, DJANGO_SETTINGS_MODULE: "phase20g_settings",
    PYTHONPATH: ["/tmp/opencode", backendDir].join(path.delimiter), PYTHONUNBUFFERED: "1" },
});
django.stderr.on("data", () => { /* isolated server diagnostics are not part of evidence output */ });

tracked("npm", ["run", "start", "--", "-p", String(nextPort)], {
  cwd: root,
  stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, BACKEND_URL: `http://127.0.0.1:${djangoPort}`, NEXT_PUBLIC_SITE_URL: origin,
    SITE_PROFILE_SLUG: "fixture", CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME ?? "test-cloud" },
});

let socket;
try {
  await Promise.all([
    waitHttp(`http://127.0.0.1:${djangoPort}/api/v1/public/site-settings/fixture`),
    waitHttp(origin),
  ]);

  const profile = await mkdtemp("/tmp/opencode/phase20g-chrome-");
  const chrome = tracked("google-chrome", ["--headless", "--disable-gpu", "--no-sandbox", "--no-first-run",
    "--remote-allow-origins=*", `--remote-debugging-port=${chromePort}`, `--user-data-dir=${profile}`, "about:blank"],
  { stdio: ["ignore", "pipe", "pipe"] });
  chrome.stderr.on("data", () => { /* browser diagnostics are collected through CDP instead */ });

  let chromeReady = false;
  for (let attempt = 0; attempt < 120 && !chromeReady; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${chromePort}/json/version`);
      chromeReady = response.ok;
    } catch { await sleep(250); }
  }
  if (!chromeReady) throw new Error("Chrome DevTools endpoint did not start.");
  const target = await (await fetch(`http://127.0.0.1:${chromePort}/json/new?about:blank`, { method: "PUT" })).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  let requestId = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const handlers = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) handlers.reject(new Error(message.error.message));
      else handlers.resolve(message.result);
    }
    if (message.method === "Runtime.exceptionThrown") {
      browserErrors.push(message.params.exceptionDetails?.text ?? "Uncaught browser exception");
    }
    if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      browserErrors.push(message.params.entry.text);
    }
  });
  function send(method, params = {}) {
    const id = ++requestId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 30000);
      pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => {
        clearTimeout(timer); reject(error);
      } });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const response = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true,
      userGesture: true });
    if (response.exceptionDetails) throw new Error(`Browser evaluation failed: ${expression.slice(0, 120)}`);
    return response.result.value;
  }
  async function waitFor(expression, timeout = 20000) {
    const ready = await evaluate(`new Promise(resolve => {
      const start = performance.now();
      function frame() {
        let ok = false;
        try { ok = Boolean(${expression}); } catch { ok = false; }
        if (ok) return resolve(true);
        if (performance.now() - start > ${timeout}) return resolve(false);
        requestAnimationFrame(frame);
      }
      frame();
    })`).catch(() => false);
    if (!ready) {
      const state = await evaluate("location.href + ' :: ' + document.body.innerText.slice(0, 400).replace(/\\s+/g, ' ')")
        .catch(() => "state unavailable");
      throw new Error(`Browser condition not met: ${expression}. Page: ${state}`);
    }
  }
  async function navigate(route, readyExpression) {
    await send("Page.navigate", { url: `${origin}${route}` });
    await waitFor(`document.readyState === 'complete' && (${readyExpression})`);
    await evaluate("document.fonts.ready.then(() => true)");
  }
  async function viewport(width, height = 1000) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  }
  async function shot(name) {
    const image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    await writeFile(path.join(screenshotDir, name), Buffer.from(image.data, "base64"));
  }
  async function assert(expression, label) {
    if (!await evaluate(expression)) throw new Error(label);
  }
  async function setValue(selector, value) {
    await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype
        : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
  }
  async function setValueByLabel(labelText, value) {
    const changed = await evaluate(`(() => {
      const label = [...document.querySelectorAll('label')].find(item => item.textContent.trim().startsWith(${JSON.stringify(labelText)}));
      const el = label?.querySelector('input');
      if (!el) return false;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    if (!changed) throw new Error(`Label not found: ${labelText}`);
  }
  async function clickText(selector, text) {
    const clicked = await evaluate(`(() => {
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .find(item => item.textContent.trim() === ${JSON.stringify(text)});
      if (!el) return false;
      el.click(); return true;
    })()`);
    if (!clicked) throw new Error(`Control not found: ${selector} / ${text}`);
  }
  async function clickFirst(expression) {
    const clicked = await evaluate(`(() => { const el = ${expression}; if (!el) return false; el.click(); return true; })()`);
    if (!clicked) throw new Error(`Control not found: ${expression}`);
  }
  async function dialogText(fragment) {
    await waitFor(`[...document.querySelectorAll('dialog[open]')].some(item => item.innerText.includes(${JSON.stringify(fragment)}))`);
    const text = await evaluate(`(() => {
      const dialog = [...document.querySelectorAll('dialog[open]')]
        .find(item => item.innerText.includes(${JSON.stringify(fragment)}));
      return dialog ? dialog.innerText : null;
    })()`);
    if (!text) throw new Error(`Dialog not found: ${fragment}`);
    return text;
  }
  async function clickInDialog(fragment, label) {
    await evaluate(`(() => {
      const dialog = [...document.querySelectorAll('dialog[open]')]
        .find(item => item.innerText.includes(${JSON.stringify(fragment)}));
      const button = [...(dialog?.querySelectorAll('button') ?? [])]
        .find(item => item.textContent.trim() === ${JSON.stringify(label)});
      if (!button) return false;
      button.click(); return true;
    })()`);
    try {
      await waitFor(`![...document.querySelectorAll('dialog[open]')].some(item => item.innerText.includes(${JSON.stringify(fragment)}))`);
    } catch {
      const dialogs = await evaluate("[...document.querySelectorAll('dialog[open]')].map(item => item.innerText.slice(0, 400))");
      const notices = await evaluate("[...document.querySelectorAll('[role=status],[role=alert]')].map(item => item.textContent)");
      throw new Error(`Dialog action did not close (${fragment}). Dialogs: ${dialogs.join(' | ')}. Notices: ${notices.join(' | ')}.`);
    }
  }
  async function press(key, code, keyCode, modifiers = 0) {
    const params = { key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers };
    await send("Input.dispatchKeyEvent", { type: "keyDown", ...params });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...params });
  }
  async function noOverflow(route) {
    const state = await evaluate(`({
      overflow: Math.round(document.documentElement.scrollWidth - window.innerWidth),
      width: window.innerWidth,
      offenders: [...document.querySelectorAll('*')]
        .filter(el => el.getBoundingClientRect().right > window.innerWidth + 1)
        .slice(0, 8)
        .map(el => el.tagName + '.' + String(el.className).slice(0, 60) + '@' + Math.round(el.getBoundingClientRect().right)),
      chain: (() => { const result = []; let el = document.querySelector('.news-table');
        while (el && result.length < 10) { const style = getComputedStyle(el); result.push(
          el.tagName + '.' + String(el.className).slice(0, 40) + ' scroll=' + el.scrollWidth + ' client=' + el.clientWidth +
          ' rect=' + Math.round(el.getBoundingClientRect().width) + ' overflow=' + style.overflowX + ' min=' + style.minWidth);
          el = el.parentElement; }
        return result; })(),
      offenderChain: (() => { const el = [...document.querySelectorAll('*')]
          .sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right)[0];
        const result = []; let node = el;
        while (node && result.length < 8) { const style = getComputedStyle(node); result.push(
          node.tagName + '.' + String(node.className).slice(0, 40) + ' right=' + Math.round(node.getBoundingClientRect().right) +
          ' scroll=' + node.scrollWidth + ' client=' + node.clientWidth + ' overflow=' + style.overflowX);
          node = node.parentElement; }
        return result; })()
    })`);
    if (state.overflow > 1) {
      throw new Error(`Horizontal overflow ${state.overflow}px at ${state.width}px on ${origin}${route}: ${state.offenders.join(', ')} | ${state.chain.join(' ; ')} | OFFENDER ${state.offenderChain.join(' ; ')}`);
    }
  }
  async function captureSection(route, readyExpression, base) {
    for (const width of [1440, 768, 390]) {
      await viewport(width);
      await navigate(route, readyExpression);
      await noOverflow(route);
      await shot(`${base}-${width}.png`);
    }
  }

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");

  // Authenticate through the real administrator sign-in form and BFF.
  await viewport(1440);
  await navigate("/admin", "document.body.textContent.includes('Administrator sign in')");
  await setValue("input[name=username]", "phase20g");
  await setValue("input[name=password]", "FixturePass123!");
  await clickText("button", "Sign in");
  await waitFor("location.pathname === '/admin/dashboard' && document.body.textContent.includes('Admin Studio')");
  await clickFirst("document.querySelector('a[href=\"/admin/newsletter\"]')");
  await waitFor("document.body.textContent.includes('Newsletter workspace')");

  // Baseline screenshots for every workspace section at three widths.
  const sections = [
    ["/admin/newsletter", "document.body.textContent.includes('Provider accepted')", "overview"],
    ["/admin/newsletter/subscribers", "document.querySelectorAll('.news-table tbody tr').length > 0", "subscribers"],
    ["/admin/newsletter/campaigns", "document.querySelectorAll('.news-campaign-card').length > 0", "campaigns"],
    ["/admin/newsletter/campaigns/1", "!!document.querySelector('.news-config-summary')", "campaign-editor"],
    ["/admin/newsletter/delivery-reports", "document.querySelectorAll('.news-delivery-card').length > 0", "delivery-reports"],
    ["/admin/newsletter/suppression", "document.querySelectorAll('.news-table tbody tr').length > 0", "suppression"],
    ["/admin/newsletter/settings", "document.querySelectorAll('.news-boolean-list li').length > 0", "settings"],
  ];
  for (const [route, ready, base] of sections) await captureSection(route, ready, base);

  // Overview: interactive chart and honest provider-acceptance wording.
  await viewport(1440);
  await navigate("/admin/newsletter", "document.body.textContent.includes('Provider accepted')");
  await clickText("button", "New this month");
  await waitFor("document.querySelector('.news-segmented button[aria-pressed=true]').textContent.includes('New this month')");
  await clickFirst("document.querySelectorAll('.news-chart-bar')[2]");
  await assert("document.body.textContent.includes('inbox not confirmed') || document.body.textContent.includes('does not confirm inbox delivery')",
    "Provider acceptance must not be described as inbox delivery.");
  await shot("overview-chart-1440.png");

  // Subscribers: filter, consent drawer, suppression confirmation and destructive confirmation.
  await navigate("/admin/newsletter/subscribers", "document.querySelectorAll('.news-table tbody tr').length > 0");
  await setValue(".news-filters input[type=search]", "ada");
  await waitFor("document.querySelectorAll('.news-table tbody tr').length === 1");
  await shot("subscribers-filter-1440.png");
  await clickFirst("document.querySelector('.news-table tbody button')");
  await dialogText("Consent history");
  await assert("document.querySelector('dialog[open] ol')?.children.length > 0", "Consent history is missing.");
  await shot("subscriber-detail-1440.png");
  await viewport(390);
  await noOverflow("/admin/newsletter/subscribers");
  await shot("subscriber-detail-390.png");
  await viewport(1440);
  await clickText("button", "Suppress address");
  await dialogText("Suppress this address?");
  await assert("[...document.querySelectorAll('dialog[open]')].some(dialog => dialog.contains(document.activeElement))",
    "Confirmation focus escaped the dialog.");
  await shot("subscriber-suppress-dialog-1440.png");
  await press("Escape", "Escape", 27);
  await waitFor("![...document.querySelectorAll('dialog[open]')].some(item => item.innerText.includes('Suppress this address?'))");
  await clickInDialog("Consent history", "Close");
  await clickText("button", "Reset filters");
  await setValue(".news-filters input[type=search]", "sade");
  await waitFor("document.querySelectorAll('.news-table tbody tr').length === 1");
  await clickFirst("document.querySelector('.news-table tbody button')");
  await clickText("button", "Delete or anonymize");
  await dialogText("Delete or anonymize this subscriber?");
  await shot("subscriber-delete-dialog-1440.png");
  await press("Escape", "Escape", 27);
  await clickInDialog("Consent history", "Close");

  // Campaign editor: rich text, save, preview and explicit delivery confirmations.
  await navigate("/admin/newsletter/campaigns/new", "!!document.querySelector('[data-testid=article-body-editor]')");
  await setValueByLabel("Internal title", "Browser verification edition");
  await setValueByLabel("Email subject", "Browser verification subject");
  await setValueByLabel("Preview text", "Prepared in a real browser run.");
  await clickFirst("document.querySelector('[data-testid=article-body-editor]')");
  await send("Input.insertText", { text: "Browser-created newsletter content for verification." });
  await waitFor("document.body.textContent.includes('Unsaved changes')");
  await clickText("button", "Save draft");
  await waitFor("location.pathname !== '/admin/newsletter/campaigns/new' && !!document.querySelector('iframe[title=\"Desktop newsletter preview\"]')");
  await noOverflow("/admin/newsletter/campaigns/new");
  await shot("editor-preview-1440.png");
  await viewport(390);
  await noOverflow("location.pathname");
  await shot("editor-preview-390.png");
  await viewport(1440);
  await clickText("button", "Confirm and activate");
  await dialogText("Activate this campaign?");
  await shot("editor-activate-dialog-1440.png");
  await press("Escape", "Escape", 27);
  await setValue("input[type=email]", "approved@fixture.test");
  await clickText("button", "Send test email");
  await dialogText("Send a test email?");
  await press("Escape", "Escape", 27);

  // Campaigns: duplicate/archive workflow and preview drawer.
  await navigate("/admin/newsletter/campaigns", "document.querySelectorAll('.news-campaign-card').length > 0");
  const before = await evaluate("document.querySelectorAll('.news-campaign-card').length");
  await clickFirst("document.querySelector('.news-campaign-card button')");
  await dialogText("Duplicate this campaign?");
  await shot("campaign-duplicate-dialog-1440.png");
  await clickInDialog("Duplicate this campaign?", "Duplicate campaign");
  await waitFor(`document.querySelectorAll('.news-campaign-card').length === ${before + 1}`);
  await clickFirst(`(() => {
    const card = [...document.querySelectorAll('.news-campaign-card')].find(item =>
      [...item.querySelectorAll('dt')].some(dt => dt.textContent.trim() === 'Recipients' && dt.nextElementSibling?.textContent.trim() === '0'));
    return card && [...card.querySelectorAll('button')].find(button => button.textContent.trim() === 'Delete');
  })()`);
  await dialogText("Delete this draft?");
  await clickInDialog("Delete this draft?", "Delete draft");
  await waitFor(`document.querySelectorAll('.news-campaign-card').length === ${before}`);
  await clickFirst("[...document.querySelectorAll('.news-campaign-card button')].find(button => button.textContent.trim() === 'Preview')");
  await dialogText("Rendered email");
  await assert("!!document.querySelector('dialog[open] iframe')", "Campaign preview iframe is missing.");
  await shot("campaign-preview-1440.png");
  await clickInDialog("Campaign preview", "Close");

  // Delivery reports: filters, attempt details and conservative retry confirmation.
  await navigate("/admin/newsletter/delivery-reports", "document.querySelectorAll('.news-delivery-card').length > 0");
  await setValue(".news-filters input[type=search]", "fixture-retryable");
  await waitFor("document.querySelectorAll('.news-delivery-card').length === 1 && !!document.querySelector('.news-delivery-card button')");
  await shot("delivery-filter-1440.png");
  await clickText("button", "Retry");
  await dialogText("Queue a bounded retry?");
  await assert("[...document.querySelectorAll('dialog[open]')].some(dialog => dialog.contains(document.activeElement))",
    "Retry confirmation focus escaped the dialog.");
  await shot("delivery-retry-dialog-1440.png");
  await press("Escape", "Escape", 27);
  await clickText("button", "Reset filters");
  await clickFirst("document.querySelector('.news-attempt-details summary')");
  await assert("document.querySelector('.news-attempt-details ol')?.children.length > 0", "Attempt history is missing.");
  await shot("delivery-attempts-1440.png");

  // Suppression: add and remove an administrator entry through confirmed dialogs.
  await navigate("/admin/newsletter/suppression", "document.querySelectorAll('.news-table tbody tr').length > 0");
  await setValue("input[type=email]", "browser-add@fixture.test");
  await clickFirst("document.querySelector('form button[type=submit]')");
  await dialogText("Suppress this address?");
  await shot("suppression-dialog-1440.png");
  await clickInDialog("Suppress this address?", "Add suppression");
  await waitFor("document.body.textContent.includes('browser-add@fixture.test')");
  await setValue(".news-filters input[type=search]", "browser-add@fixture.test");
  await waitFor("document.querySelectorAll('.news-table tbody tr').length === 1");
  await clickText("button", "Remove");
  await dialogText("Remove this admin suppression?");
  await clickInDialog("Remove this admin suppression?", "Remove suppression");
  await waitFor("document.querySelectorAll('.news-table tbody tr').length === 0");

  // Settings: status only, no credential inputs or values.
  await navigate("/admin/newsletter/settings", "document.querySelectorAll('.news-boolean-list li').length > 0");
  await assert("!document.querySelector('.news-workspace-page input, .news-workspace-page textarea, .news-workspace-page select')",
    "Settings must not expose editable configuration fields.");
  await assert("document.body.textContent.includes('Presence is reported only')", "Credential presence wording is missing.");
  await shot("settings-no-credentials-1440.png");

  // Reduced motion override applies to workspace transitions.
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await navigate("/admin/newsletter", "document.body.textContent.includes('Provider accepted')");
  await assert("parseFloat(getComputedStyle(document.querySelector('.news-stat')).transitionDuration) < 0.01",
    "Reduced-motion transition override is not applied.");
  await send("Emulation.setEmulatedMedia", { features: [] });

  // Public integration on real API-backed pages.
  await captureSection("/", "document.body.textContent.includes('Ideas in your inbox')", "public-home");
  await assert("document.querySelectorAll('.news-public-panel').length >= 2", "Homepage and footer newsletter panels are missing.");
  await captureSection("/articles", "document.body.textContent.includes('Keep reading')", "public-articles");
  await captureSection("/articles/fixture-letter", "document.body.textContent.includes('Continue the conversation')",
    "public-article-detail");
  await captureSection("/newsletter", "document.body.textContent.includes('Letters with a longer shelf life')",
    "public-newsletter");
  await viewport(1440);
  await navigate("/newsletter", "document.body.textContent.includes('Letters with a longer shelf life')");
  await assert("!!document.querySelector('input[type=email][required]') && !!document.querySelector('input[type=checkbox][required]')",
    "Public consent form is missing required accessible fields.");

  if (browserErrors.length) throw new Error(`Browser errors: ${browserErrors.slice(0, 3).join(" | ")}`);
  const files = await import("node:fs/promises").then((fs) => fs.readdir(screenshotDir));
  console.log(`Phase 20G browser evidence complete: ${files.filter((name) => name.endsWith(".png")).length} screenshots.`);
} finally {
  try { socket?.close(); } catch { /* already closed */ }
  cleanup();
}
