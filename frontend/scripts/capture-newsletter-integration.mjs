// Phase 20H end-to-end evidence: real Django API + Next.js BFF + Chrome, with Resend
// replaced inside the isolated Django process only. No production data, key or live send.
import { execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const nextPort = 14026;
const djangoPort = 14025;
const chromePort = 14027;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backendDir = path.resolve(root, "../backend");
const screenshotDir = process.env.NEWSLETTER_SCREENSHOT_DIR ?? path.resolve(root, "../report/assets/phase-20h");
const origin = `http://127.0.0.1:${nextPort}`;
const djangoOrigin = `http://127.0.0.1:${djangoPort}`;
const venvPython = path.join(backendDir, "venv/bin/python");
const fixtureDir = "/tmp/opencode";
const fixtureDb = path.join(fixtureDir, "phase20h.sqlite3");
const providerModeFile = path.join(fixtureDir, "phase20h-provider-mode.json");
const providerLogFile = path.join(fixtureDir, "phase20h-provider-calls.jsonl");
const tokenScript = path.join(fixtureDir, "phase20h_token.py");
const seedScript = path.join(fixtureDir, "phase20h_seed.py");
const browserErrors = [];
const children = [];

const backendEnv = {
  ...process.env,
  DJANGO_SETTINGS_MODULE: "phase20h_settings",
  PYTHONPATH: [fixtureDir, backendDir].join(path.delimiter),
  PYTHON_DOTENV_DISABLED: "1",
  PYTHONUNBUFFERED: "1",
};

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
function tracked(command, args, options) {
  const child = spawn(command, args, { ...options, detached: true });
  children.push(child);
  return child;
}
function cleanup() {
  for (const child of children) {
    try { if (child.pid) process.kill(-child.pid, "SIGTERM"); }
    catch { try { child.kill("SIGTERM"); } catch { /* already stopped */ } }
  }
}
async function waitHttp(url, timeout = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return;
    } catch { /* wait for the process */ }
    await sleep(250);
  }
  throw new Error(`Service did not become ready: ${new URL(url).port}`);
}
async function django(args) {
  const { stdout, stderr } = await execFileAsync(venvPython, ["manage.py", ...args], {
    cwd: backendDir, env: backendEnv, timeout: 120000, maxBuffer: 8 * 1024 * 1024,
  });
  return { stdout: stdout.trim(), stderr: stderr.trim() };
}
async function pyJson(expression) {
  const script = `import json\nfrom core import models\nfrom core.newsletter_campaigns import eligible\nprint(json.dumps(${expression}))`;
  const { stdout } = await django(["shell", "-c", script]);
  return JSON.parse(stdout.trim().split("\n").pop());
}
async function fixtureToken(kind, identifier) {
  const args = identifier === undefined ? [tokenScript, kind] : [tokenScript, kind, String(identifier)];
  const { stdout } = await execFileAsync(venvPython, args, { cwd: backendDir, env: backendEnv, timeout: 30000 });
  return stdout.trim();
}
async function setProviderMode(behavior) {
  await writeFile(providerModeFile, JSON.stringify({ behavior }), "utf8");
}
async function providerCalls() {
  const raw = await readFile(providerLogFile, "utf8").catch(() => "");
  return raw.trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
}
async function drainOutbox() {
  return (await django(["process_newsletter_outbox", "--batch-size=25", "--max-batches=2"])).stdout;
}
async function drainCampaigns(campaignId) {
  return (await django(["process_newsletter_campaigns", `--campaign-id=${campaignId}`,
    "--batch-size=25", "--max-batches=2"])).stdout;
}
function require(condition, label) {
  if (!condition) throw new Error(label);
}

await mkdir(screenshotDir, { recursive: true });
await rm(fixtureDb, { force: true });
await rm(providerLogFile, { force: true });
await setProviderMode("accept");
await django(["migrate", "--noinput"]);
await execFileAsync(venvPython, [seedScript], { cwd: backendDir, env: backendEnv, timeout: 60000 });
const config = await django(["check_newsletter_config"]);
require(config.stdout.includes("newsletter_config=valid"), "Newsletter fixture configuration is invalid.");
console.log("fixture: fresh SQLite database seeded; Resend transport replaced in-process");

const djangoServer = tracked(venvPython, ["manage.py", "runserver", `127.0.0.1:${djangoPort}`, "--noreload"], {
  cwd: backendDir,
  stdio: ["ignore", "pipe", "pipe"],
  env: backendEnv,
});
djangoServer.stdout.on("data", () => { /* isolated server diagnostics are not part of evidence output */ });
djangoServer.stderr.on("data", () => { /* isolated server diagnostics are not part of evidence output */ });

const next = tracked("npm", ["run", "start", "--", "-p", String(nextPort)], {
  cwd: root,
  stdio: ["ignore", "pipe", "pipe"],
  env: {
    ...process.env,
    BACKEND_URL: djangoOrigin,
    NEXT_PUBLIC_SITE_URL: origin,
    NEXT_PUBLIC_MEDIA_CLOUD_NAME: "test-cloud",
    CLOUDINARY_CLOUD_NAME: "test-cloud",
    SITE_PROFILE_SLUG: "fixture",
  },
});
next.stdout.on("data", () => { /* production server diagnostics are not part of evidence output */ });
next.stderr.on("data", () => { /* production server diagnostics are not part of evidence output */ });

let socket;
try {
  await Promise.all([
    waitHttp(`${djangoOrigin}/api/v1/public/newsletter/status`),
    waitHttp(origin),
  ]);
  const statusResponse = await fetch(`${djangoOrigin}/api/v1/public/newsletter/status`);
  const statusPayload = await statusResponse.json();
  require(statusResponse.status === 200 && statusPayload.available === true, "Backend gate did not report availability.");
  require(Object.keys(statusPayload).length === 1, "Status endpoint exposed more than a privacy-safe boolean.");
  require((statusResponse.headers.get("cache-control") ?? "").includes("no-store"), "Status endpoint is cacheable.");
  console.log("backend gate: privacy-safe boolean verified");

  const profile = await mkdtemp(path.join(fixtureDir, "phase20h-chrome-"));
  const chrome = tracked("google-chrome", ["--headless", "--disable-gpu", "--no-sandbox", "--no-first-run",
    "--remote-allow-origins=*", `--remote-debugging-port=${chromePort}`, `--user-data-dir=${profile}`, "about:blank"],
  { stdio: ["ignore", "pipe", "pipe"] });
  chrome.stdout.on("data", () => { /* browser diagnostics are collected through CDP */ });
  chrome.stderr.on("data", () => { /* browser diagnostics are collected through CDP */ });

  let chromeReady = false;
  for (let attempt = 0; attempt < 120 && !chromeReady; attempt += 1) {
    try { chromeReady = (await fetch(`http://127.0.0.1:${chromePort}/json/version`)).ok; }
    catch { await sleep(250); }
  }
  require(chromeReady, "Chrome DevTools endpoint did not start.");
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
    if (message.method === "Log.entryAdded" && message.params.entry.level === "error"
      && message.params.entry.source !== "network") {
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
      pending.set(id, {
        resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (error) => { clearTimeout(timer); reject(error); },
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const response = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true,
      userGesture: true });
    if (response.exceptionDetails) throw new Error(`Browser evaluation failed: ${expression.slice(0, 160)}`);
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
      const state = await evaluate("location.href + ' :: ' + document.body.innerText.slice(0, 500).replace(/\\s+/g, ' ')")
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
    require(await evaluate(expression), label);
  }
  async function setValue(selector, value) {
    const changed = await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype
        : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    require(changed, `Field not found: ${selector}`);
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
    require(changed, `Label not found: ${labelText}`);
  }
  async function clickText(selector, text) {
    const clicked = await evaluate(`(() => {
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .find(item => item.textContent.trim() === ${JSON.stringify(text)});
      if (!el || el.disabled) return false;
      el.click(); return true;
    })()`);
    require(clicked, `Control not found: ${selector} / ${text}`);
  }
  async function clickFirst(expression) {
    const clicked = await evaluate(`(() => { const el = ${expression}; if (!el || el.disabled) return false; el.click(); return true; })()`);
    require(clicked, `Control not found: ${expression}`);
  }
  async function dialogText(fragment) {
    await waitFor(`[...document.querySelectorAll('dialog[open]')].some(item => item.innerText.includes(${JSON.stringify(fragment)}))`);
    const text = await evaluate(`(() => {
      const dialog = [...document.querySelectorAll('dialog[open]')].find(item => item.innerText.includes(${JSON.stringify(fragment)}));
      return dialog ? dialog.innerText : null;
    })()`);
    require(text, `Dialog not found: ${fragment}`);
    return text;
  }
  async function clickInDialog(fragment, label) {
    await evaluate(`(() => {
      const dialog = [...document.querySelectorAll('dialog[open]')]
        .find(item => item.innerText.includes(${JSON.stringify(fragment)}));
      const button = [...(dialog?.querySelectorAll('button') ?? [])]
        .find(item => item.textContent.trim() === ${JSON.stringify(label)});
      if (!button || button.disabled) return false;
      button.click(); return true;
    })()`);
    await waitFor(`![...document.querySelectorAll('dialog[open]')].some(item => item.innerText.includes(${JSON.stringify(fragment)}))`);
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
        .slice(0, 6)
        .map(el => el.tagName + '.' + String(el.className).slice(0, 50))
    })`);
    require(state.overflow <= 1, `Horizontal overflow ${state.overflow}px at ${state.width}px on ${route}: ${state.offenders.join(', ')}`);
  }
  async function a11y(label) {
    const state = await evaluate(`({
      h1: document.querySelectorAll('h1').length,
      unlabelledInputs: [...document.querySelectorAll('input')].filter(el =>
        !el.closest('label') && !(el.id && document.querySelector('label[for="' + el.id + '"]'))).map(el => el.name || el.type),
      unlabelledButtons: [...document.querySelectorAll('button')].filter(el =>
        !el.textContent.trim() && !el.getAttribute('aria-label')).length,
      unlabelledLinks: [...document.querySelectorAll('a')].filter(el =>
        !el.textContent.trim() && !el.getAttribute('aria-label')).length,
      live: document.querySelectorAll('[aria-live]').length
    })`);
    require(state.h1 >= 1, `${label}: missing h1`);
    require(state.unlabelledInputs.length === 0, `${label}: unlabelled inputs ${state.unlabelledInputs.join(', ')}`);
    require(state.unlabelledButtons === 0, `${label}: unlabelled buttons`);
    require(state.unlabelledLinks === 0, `${label}: unlabelled links`);
    require(state.live >= 1, `${label}: missing live status region`);
  }
  async function publicAction(action, body) {
    return evaluate(`fetch("/api/newsletter/${action}", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: ${JSON.stringify(JSON.stringify(body))} })
      .then(async response => ({ status: response.status, body: await response.json().catch(() => null) }))`);
  }

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");

  // Public gate, consent form, accessibility and three-width responsive evidence.
  await viewport(1440);
  await navigate("/newsletter", "document.body.textContent.includes('Letters with a longer shelf life') && !!document.querySelector('.news-public-form')");
  const unauthorised = await evaluate(`fetch('/api/studio/newsletter-subscribers', { cache: 'no-store' })
    .then(async response => ({ status: response.status, text: (await response.text()).slice(0, 200) }))`);
  require([401, 403].includes(unauthorised.status), `Unauthenticated admin API returned ${unauthorised.status}.`);
  await a11y("public newsletter");
  await assert("!!document.querySelector('input[type=email][required]') && !!document.querySelector('input[type=checkbox][required]')",
    "Consent form is missing required accessible fields.");
  await shot("01-public-newsletter-1440.png");
  for (const width of [768, 390]) {
    await viewport(width);
    await waitFor("!!document.querySelector('.news-public-form')");
    await noOverflow('/newsletter');
    await shot(`01-public-newsletter-${width}.png`);
  }
  console.log("public: backend-authoritative gate, consent fields, accessibility and responsive layout verified");

  // Definitive confirmation rejection, then a real resend and confirmation rotation.
  await viewport(1440);
  await navigate("/newsletter", "!!document.querySelector('.news-public-form')");
  await setProviderMode("http_400");
  await setValue("input[type=email]", "failed@fixture.test");
  await clickFirst("document.querySelector('input[type=checkbox][name=consent]')");
  await clickText("button", "Subscribe");
  await sleep(1000);
  await waitFor("document.body.textContent.includes('If eligible, you will receive an email with a confirmation link')");
  await drainOutbox();
  const failedState = await pyJson(`{
    'state': models.NewsletterOutboxMessage.objects.filter(kind='confirm', subscriber__email='failed@fixture.test').first().state,
    'failure': models.NewsletterOutboxMessage.objects.filter(kind='confirm', subscriber__email='failed@fixture.test').first().failure_class,
    'status': models.NewsletterOutboxMessage.objects.filter(kind='confirm', subscriber__email='failed@fixture.test').first().provider_status
  }`);
  require(failedState.state === "failed" && failedState.failure === "provider_rejected" && failedState.status === 400,
    "Failed confirmation email was not classified terminally.");
  await setProviderMode("accept");
  const resent = await publicAction("resend", { email: "FAILED@fixture.test" });
  require(resent.status === 202, `Resend endpoint returned ${resent.status}.`);
  await drainOutbox();
  const resendToken = await fixtureToken("resend");
  await navigate(`/newsletter/confirm#${resendToken}`, "document.body.textContent.includes('Confirm subscription')");
  await clickText("button", "Confirm subscription");
  await waitFor("document.body.textContent.includes('Your subscription is confirmed.')");
  const confirmedAfterResend = await pyJson(`models.NewsletterSubscriber.objects.filter(email='failed@fixture.test', status='confirmed').exists()`);
  require(confirmedAfterResend === true, "Resend confirmation did not confirm the subscriber.");
  await shot("02-resend-confirmation-1440.png");
  console.log("confirmation: definitive rejection, resend, token rotation and confirm verified");

  // Duplicate rapid subscriptions must not queue or send duplicate confirmations.
  const duplicate = await evaluate(`(async () => {
    const results = [];
    for (const email of ['DUP@fixture.test', 'dup@fixture.test', 'Dup@fixture.test', 'dup@fixture.test']) {
      const response = await fetch('/api/newsletter/subscribe', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, consent: true }) });
      results.push(response.status);
    }
    return results;
  })()`);
  require(duplicate.length === 4 && duplicate.every((status) => status === 202),
    `Duplicate subscriptions were rejected: ${duplicate.join(',')}`);
  const duplicateRows = await pyJson(`{
    'subscribers': models.NewsletterSubscriber.objects.filter(email='dup@fixture.test').count(),
    'confirms': models.NewsletterOutboxMessage.objects.filter(kind='confirm', subscriber__email='dup@fixture.test').count()
  }`);
  require(duplicateRows.subscribers === 1 && duplicateRows.confirms === 1, "Duplicate subscriptions created duplicate rows.");
  await drainOutbox();
  const dupSends = (await providerCalls()).filter((call) => (call.to ?? []).includes("dup@fixture.test"));
  require(dupSends.length === 1, `Duplicate subscription produced ${dupSends.length} provider calls.`);
  console.log("duplicates: four rapid subscriptions produced one subscriber and one provider call");

  // Clean happy-path subscription through the rendered public form.
  await navigate("/newsletter", "!!document.querySelector('.news-public-form')");
  await setValue("input[type=email]", "browser@fixture.test");
  await clickFirst("document.querySelector('input[type=checkbox][name=consent]')");
  await clickText("button", "Subscribe");
  await waitFor("document.body.textContent.includes('If eligible, you will receive an email with a confirmation link')");
  await drainOutbox();
  const primaryToken = await fixtureToken("confirm");
  await navigate(`/newsletter/confirm#${primaryToken}`, "document.body.textContent.includes('Confirm subscription')");
  await clickText("button", "Confirm subscription");
  await waitFor("document.body.textContent.includes('Your subscription is confirmed.')");
  await drainOutbox();
  const primaryState = await pyJson(`{
    'status': models.NewsletterSubscriber.objects.get(email='browser@fixture.test').status,
    'welcome': models.NewsletterOutboxMessage.objects.filter(kind='welcome', subscriber__email='browser@fixture.test').first().state
  }`);
  require(primaryState.status === "confirmed" && primaryState.welcome === "accepted", "Primary subscriber confirmation/outbox state is wrong.");
  console.log("subscription: queued confirmation, mocked processing and confirmed subscriber verified");

  // Authenticate through the real admin form and BFF.
  await navigate("/admin", "document.body.textContent.includes('Administrator sign in')");
  await setValue("input[name=username]", "phase20h");
  await setValue("input[name=password]", "FixturePass123!");
  await clickText("button", "Sign in");
  await waitFor("location.pathname === '/admin/dashboard' && document.body.textContent.includes('Admin Studio')");
  await clickFirst("document.querySelector('a[href=\"/admin/newsletter\"]')");
  await waitFor("document.body.textContent.includes('Newsletter workspace')");
  console.log("admin: real sign-in form and newsletter navigation verified");

  const exportHeaders = await evaluate(`fetch('/api/studio/newsletter-export', { cache: 'no-store' })
    .then(async response => ({ status: response.status, cache: response.headers.get('cache-control'), robots: response.headers.get('x-robots-tag') }))`);
  require(exportHeaders.status === 200, `CSV export returned ${exportHeaders.status}.`);
  require((exportHeaders.cache ?? "").includes("no-store") && (exportHeaders.robots ?? "").includes("noindex"),
    "CSV export is missing private/no-store/noindex headers.");
  console.log("privacy: unauthenticated admin access blocked and CSV export headers private");

  await navigate("/admin/newsletter/subscribers", "!!document.querySelector('.news-filters input[type=search]')");
  await setValue(".news-filters input[type=search]", "browser@fixture.test");
  await waitFor("document.querySelectorAll('.news-table tbody tr').length === 1");
  await assert("document.body.innerText.toLowerCase().includes('confirmed')", "Admin subscriber list does not show confirmed state.");
  await shot("03-admin-confirmed-subscriber-1440.png");
  await clickFirst("document.querySelector('.news-table tbody button')");
  await dialogText("Consent history");
  await assert("document.querySelector('dialog[open] ol')?.children.length > 0", "Consent history is empty.");
  await clickInDialog("Consent history", "Close");
  console.log("admin: confirmed subscriber and consent history verified");

  // Rich-text campaign with a published link, a registered image and a cover asset.
  await navigate("/admin/newsletter/campaigns/new", "!!document.querySelector('[data-testid=article-body-editor]')");
  await setValueByLabel("Internal title", "Phase 20H verification edition");
  await setValueByLabel("Email subject", "Phase 20H verification subject");
  await setValueByLabel("Preview text", "Prepared and verified through a real browser run.");
  await evaluate("document.querySelector('[data-testid=article-body-editor]').focus()");
  await send("Input.insertText", { text: "Read the published note for more context." });
  await waitFor("document.querySelector('[data-testid=article-body-editor]').innerText.includes('Read the published note')");
  await press("a", "KeyA", 65, 2);
  await clickFirst("document.querySelector('[data-testid=editor-link]')");
  await waitFor("!!document.querySelector('dialog[open] [data-testid=editor-link-url]')");
  await setValue("[data-testid=editor-link-url]", `${process.env.NEWSLETTER_SITE_URL}/articles/fixture-letter`);
  await clickInDialog("Add link", "Apply link");
  await waitFor("!!document.querySelector('[data-testid=article-body-editor] a[href*=\"fixture-letter\"]')");
  await press("ArrowRight", "ArrowRight", 39);
  await clickText("button", "Insert image");
  await waitFor("[...document.querySelectorAll('dialog[open]')].some(dialog => dialog.innerText.includes('Insert image')) && [...document.querySelectorAll('dialog[open] li button')].some(button => button.textContent.trim() === 'Select')");
  await clickFirst("[...document.querySelectorAll('dialog[open] li button')].find(button => button.textContent.trim() === 'Select')");
  await waitFor("!!document.querySelector('[data-testid=article-body-editor] img')");
  await clickText("button", "Select cover image");
  await waitFor("[...document.querySelectorAll('dialog[open]')].some(dialog => dialog.innerText.includes('Select cover image')) && [...document.querySelectorAll('dialog[open] li button')].some(button => button.textContent.trim() === 'Select')");
  await clickFirst("[...document.querySelectorAll('dialog[open] li button')].find(button => button.textContent.trim() === 'Select')");
  await waitFor("document.body.textContent.includes('Selected cover asset')");
  await clickText(".news-form-footer button", "Save draft");
  await waitFor("location.pathname.match(/\\/campaigns\\/\\d+$/) && !!document.querySelector('iframe[title=\"Desktop newsletter preview\"]')");
  const campaignPath = await evaluate("location.pathname");
  const campaignId = Number(campaignPath.split("/").pop());
  require(Number.isInteger(campaignId) && campaignId > 0, "Campaign was not saved with a real id.");
  const desktopDoc = await evaluate(`document.querySelector('iframe[title="Desktop newsletter preview"]')?.srcdoc || ''`);
  require(desktopDoc.includes("/articles/fixture-letter") && desktopDoc.includes("res.cloudinary.com"),
    "Rendered campaign preview is missing the published link or image.");
  await noOverflow('/admin/newsletter/campaigns/' + campaignId);
  await shot("04-campaign-editor-desktop-1440.png");
  await evaluate(`document.querySelector('details.news-preview-details').open = true`);
  await viewport(390);
  await noOverflow('/admin/newsletter/campaigns/' + campaignId);
  await shot("04-campaign-editor-mobile-390.png");
  await viewport(1440);
  console.log("campaign: rich text, published link, media, cover, save and previews verified");

  // Reopen the saved campaign and confirm content plus real recipient count.
  await navigate(`/admin/newsletter/campaigns/${campaignId}`, "!!document.querySelector('[data-testid=article-body-editor]') && !!document.querySelector('.news-preview-panel')");
  await waitFor("!!document.querySelector('[data-testid=article-body-editor] a') && !!document.querySelector('[data-testid=article-body-editor] img')");
  const expectedRecipients = await pyJson(`eligible().count()`);
  const shownRecipients = await evaluate(`(() => {
    const dt = [...document.querySelectorAll('.news-preview-panel dt')].find(item => item.textContent.trim() === 'Eligible recipients');
    return Number(dt?.nextElementSibling?.textContent.trim());
  })()`);
  require(shownRecipients === expectedRecipients && expectedRecipients > 0, "Preview recipient count does not match database eligibility.");

  // Mocked test email through the real admin action.
  const testRecipient = process.env.NEWSLETTER_TEST_RECIPIENTS?.split(",")[0]?.trim();
  require(testRecipient, "No fixture test recipient is configured.");
  await setValue(".news-preview-panel input[type=email]", testRecipient);
  await clickText("button", "Send test email");
  await dialogText("Send a test email?");
  await shot("05-test-email-confirmation-1440.png");
  await clickInDialog("Send a test email?", "Send test email");
  await waitFor("document.body.textContent.includes('Test delivery state: accepted')");
  const testState = await pyJson(`models.NewsletterTestDelivery.objects.order_by('-pk').first().state`);
  require(testState === "accepted", "Mocked test email was not accepted.");
  console.log("delivery: mocked test email accepted through the admin workflow");

  // Explicit activation, bounded worker processing and duplicate-run safety.
  await clickText("button", "Confirm and activate");
  const activationDialog = await dialogText("Activate this campaign?");
  require(activationDialog.includes(String(expectedRecipients)), "Activation dialog did not show the real recipient count.");
  await shot("06-activation-confirmation-1440.png");
  await clickInDialog("Activate this campaign?", "Activate campaign");
  await waitFor("document.body.textContent.includes('Campaign queued for')");
  const activation = await pyJson(`{
    'status': models.NewsletterCampaign.objects.get(pk=${campaignId}).status,
    'deliveries': models.NewsletterCampaign.objects.get(pk=${campaignId}).deliveries.count()
  }`);
  require(activation.status === "sending" && activation.deliveries === expectedRecipients, "Activation did not queue the exact recipient set.");
  const campaignStats = await drainCampaigns(campaignId);
  require(campaignStats.includes(`accepted=${expectedRecipients}`), `Campaign worker result was unexpected: ${campaignStats}`);
  const deliveryState = await pyJson(`{
    'accepted': models.NewsletterDelivery.objects.filter(campaign_id=${campaignId}, state='accepted').count(),
    'providerIds': models.NewsletterDelivery.objects.filter(campaign_id=${campaignId}).exclude(provider_id='').count()
  }`);
  require(deliveryState.accepted === expectedRecipients && deliveryState.providerIds === expectedRecipients,
    "Delivery results do not match accepted provider outcomes.");
  const beforeDuplicateRun = (await providerCalls()).filter((call) => call.subject === "Phase 20H verification subject").length;
  await drainCampaigns(campaignId);
  const afterDuplicateRun = (await providerCalls()).filter((call) => call.subject === "Phase 20H verification subject").length;
  require(beforeDuplicateRun === afterDuplicateRun, "A second worker run replayed provider calls.");
  await shot("07-campaign-delivery-results-1440.png");
  console.log("delivery: explicit activation, exact recipient counts, worker results and duplicate safety verified");

  // Unsubscribe through the page, then prove later exclusion with a fresh campaign.
  const unsubscribeToken = await fixtureToken("welcome");
  await navigate(`/newsletter/unsubscribe#${unsubscribeToken}`, "document.body.textContent.includes('Unsubscribe')");
  await clickText("button", "Unsubscribe");
  await waitFor("document.body.textContent.includes('You have been unsubscribed.')");
  const unsubscribed = await pyJson(`{
    'status': models.NewsletterSubscriber.objects.get(email='browser@fixture.test').status,
    'suppression': models.NewsletterSuppression.objects.filter(email='browser@fixture.test', reason='unsubscribe').exists()
  }`);
  require(unsubscribed.status === "unsubscribed" && unsubscribed.suppression, "Unsubscribe did not suppress the address.");
  await shot("08-unsubscribe-1440.png");
  await navigate("/admin/newsletter/campaigns/new", "!!document.querySelector('[data-testid=article-body-editor]')");
  await setValueByLabel("Internal title", "Phase 20H exclusion edition");
  await setValueByLabel("Email subject", "Phase 20H exclusion subject");
  await evaluate("document.querySelector('[data-testid=article-body-editor]').focus()");
  await send("Input.insertText", { text: "A later edition that must exclude unsubscribed recipients." });
  await waitFor("document.querySelector('[data-testid=article-body-editor]').innerText.includes('A later edition')");
  await clickText(".news-form-footer button", "Save draft");
  await waitFor("location.pathname.match(/\\/campaigns\\/\\d+$/) && !!document.querySelector('.news-preview-panel')");
  await waitFor(`(() => {
    const dt = [...document.querySelectorAll('.news-preview-panel dt')].find(item => item.textContent.trim() === 'Eligible recipients');
    return Number(dt?.nextElementSibling?.textContent.trim()) === ${expectedRecipients - 1};
  })()`);
  const eligibleEmails = await pyJson(`list(eligible().values_list('email', flat=True))`);
  require(!eligibleEmails.includes("browser@fixture.test"), "Unsubscribed address remained eligible.");
  await shot("09-later-exclusion-1440.png");
  console.log("unsubscribe: suppression recorded and later campaign excluded the address");

  // Invalid and expired confirmation links render accessible errors in the browser.
  await navigate("/newsletter/confirm#" + "A".repeat(43), "document.body.textContent.includes('Confirm subscription')");
  await clickText("button", "Confirm subscription");
  await waitFor("document.querySelector('[role=alert]')?.textContent.includes('invalid or expired')");
  await shot("10-invalid-token-1440.png");
  await navigate("/newsletter/confirm#expired-confirm-token", "document.body.textContent.includes('Confirm subscription')");
  await clickText("button", "Confirm subscription");
  await waitFor("document.querySelector('[role=alert]')?.textContent.includes('invalid or expired')");
  await shot("11-expired-token-1440.png");
  console.log("tokens: invalid and expired links rejected through the public BFF");

  const calls = await providerCalls();
  require(calls.length > 0, "No mocked provider calls were recorded.");
  require(calls.every((call) => call.timeout === 10 && call.url === "https://api.resend.com/emails"),
    "Provider calls were not sent through the bounded fake Resend transport.");
  const idempotencyKeys = calls.map((call) => call.idempotency_key);
  require(idempotencyKeys.every((key) => /^newsletter-(outbox|test|campaign)\/.+/.test(key)),
    "Provider calls are missing stable newsletter idempotency keys.");
  require(new Set(idempotencyKeys).size === idempotencyKeys.length,
    "Provider idempotency keys were reused for distinct messages.");
  const failedConfirmCall = calls.find((call) => call.behavior === "http_400"
    && (call.to ?? []).includes("failed@fixture.test"));
  require(/^newsletter-outbox\/\d+\/confirm$/.test(failedConfirmCall?.idempotency_key ?? ""),
    "Failed confirmation did not use a deterministic outbox idempotency key.");
  const testCall = calls.find((call) => call.subject?.startsWith("[TEST]"));
  require(testCall?.to?.[0] === testRecipient && testCall.idempotency_key.startsWith("newsletter-test/"),
    "Mocked test email did not use its approved recipient and stable key.");
  const campaignKeys = calls.filter((call) => call.subject === "Phase 20H verification subject")
    .map((call) => call.idempotency_key);
  require(campaignKeys.length === expectedRecipients
    && campaignKeys.every((key) => key.startsWith(`newsletter-campaign/${campaignId}/`))
    && new Set(campaignKeys).size === campaignKeys.length,
  "Campaign deliveries did not use one stable idempotency key per recipient.");
  console.log("provider log: stable idempotency keys and bounded timeout verified");

  // Settings remain status-only and contain no credential inputs or values.
  await navigate("/admin/newsletter/settings", "document.querySelectorAll('.news-boolean-list li').length > 0");
  await assert("!document.querySelector('.news-workspace-page input, .news-workspace-page textarea, .news-workspace-page select')",
    "Settings exposed editable fields.");
  await assert("document.body.textContent.includes('Presence is reported only')", "Credential presence wording is missing.");
  await shot("12-settings-status-only-1440.png");

  const retention = await django(["apply_newsletter_retention"]);
  require(retention.stdout.includes("dry_run=true"), "Retention command did not default to dry run.");
  console.log(`retention: default dry run only (${retention.stdout.split("\\n")[0]})`);

  const blockingErrors = browserErrors.filter((message) => !/fixture provider rejection/.test(message));
  require(blockingErrors.length === 0, `Browser errors: ${blockingErrors.slice(0, 3).join(" | ")}`);
  const { readdir } = await import("node:fs/promises");
  const files = await readdir(screenshotDir);
  console.log(`Phase 20H end-to-end browser evidence complete: ${files.filter((name) => name.endsWith(".png")).length} screenshots.`);
} finally {
  try { socket?.close(); } catch { /* already closed */ }
  cleanup();
}
