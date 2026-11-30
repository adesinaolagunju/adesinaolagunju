// Phase 28 isolated accessibility, interaction and responsive harness.
// Real Django APIs, Next.js production build and headless Chrome are used with a
// disposable SQLite database, synthetic media names and intercepted image bytes.
import { execFile, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const backendDir = path.resolve(root, "../backend");
const nextPort = 14131;
const djangoPort = 14130;
const chromePort = 14132;
const origin = `http://127.0.0.1:${nextPort}`;
const djangoOrigin = `http://127.0.0.1:${djangoPort}`;
const fixtureDir = "/tmp/opencode";
const fixtureDb = path.join(fixtureDir, "phase28.sqlite3");
const settingsPath = path.join(fixtureDir, "phase28_settings.py");
const seedPath = path.join(fixtureDir, "phase28_seed.py");
const screenshotDir = process.env.PHASE28_SCREENSHOT_DIR ?? path.resolve(root, "../report/assets/phase-28");
const resultsPath = process.env.PHASE28_RESULTS_PATH ?? path.join(fixtureDir, "phase28-axe-results.json");
const baseline = process.env.PHASE28_BASELINE === "1";
const placeholderPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const venvPython = path.join(backendDir, "venv/bin/python");
const children = [];
const browserErrors = [];

const publicRoutes = [
  "/", "/about", "/my-story", "/journey", "/philosophy", "/vision", "/profile",
  "/education", "/experience", "/skills", "/certifications", "/resume",
  "/portfolio", "/portfolio/fixture-project", "/writing", "/articles",
  "/articles/fixture-article", "/articles/category/engineering", "/articles/tag/fixture",
  "/gallery", "/gallery/fixture-photo", "/contact", "/newsletter",
  "/newsletter/confirm", "/newsletter/unsubscribe", "/influences", "/services",
  "/initiatives", "/teaching", "/speaking", "/media", "/search", "/privacy", "/knowledge",
];
const adminRoutes = [
  "/admin", "/admin/dashboard", "/admin/design-system", "/admin/profiles",
  "/admin/profiles/1", "/admin/profiles/1/identity", "/admin/profiles/1/career",
  "/admin/profiles/1/portfolio", "/admin/editorial", "/admin/gallery",
  "/admin/professional", "/admin/writing", "/admin/writing/new", "/admin/writing/1",
  "/admin/inbox", "/admin/newsletter", "/admin/newsletter/subscribers",
  "/admin/newsletter/campaigns", "/admin/newsletter/campaigns/new",
  "/admin/newsletter/delivery-reports", "/admin/newsletter/settings",
  "/admin/newsletter/suppression", "/admin/analytics", "/admin/privacy", "/admin/security",
];
const widths = [360, 390, 768, 1024, 1440];

const settingsSource = `import os
os.environ.setdefault('SECRET_KEY', 'phase28-isolated-secret-only')
os.environ.setdefault('ISOLATED_DB_PATH', ${JSON.stringify(fixtureDb)})
from config.test_settings import *  # noqa: F403
ALLOWED_HOSTS = ['127.0.0.1', 'localhost', 'testserver']
CSRF_TRUSTED_ORIGINS = [${JSON.stringify(origin)}]
CLOUDINARY_CLOUD_NAME = 'test-cloud'
INTERNAL_AUTH_SECRET = 'phase28-isolated-internal-only'
PUBLIC_SITE_URL = ${JSON.stringify(origin)}
SECURE_SSL_REDIRECT = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
SECURE_HSTS_SECONDS = 0
NEWSLETTER_ENABLED = False
ANALYTICS_INGEST_SECRET = 'phase28-isolated-ingest-only'
`;
const seedSource = `from datetime import date, timedelta
from django.contrib.auth import get_user_model
from django.utils import timezone
from core.models import (Album, Article, Category, CareerOrganization, Credential, Education, Experience,
    GalleryCategory, GalleryEntry, GalleryTag, IdentitySection, Influence, Initiative, MediaAppearance, MediaAsset,
    MediaUsage, Programme, Project, ProjectLink, ProjectMedia, ProjectMetric, ProjectSection, Reference, Service,
    SiteProfile, SiteSettings, Skill, SkillGroup, SpeakingEvent, Tag, TeachingResource, Technology)
from core.rich_text import render_tiptap

owner = get_user_model().objects.create_superuser(username='phase28-owner', password='fixture-passphrase')
now = timezone.now()
pub = {'status': 'published', 'approved': True, 'publish_at': now - timedelta(days=1)}
profile = SiteProfile.objects.create(owner=owner, slug='fixture', display_name='Fixture Author',
    headline='Fixture headline', bio='Fixture biography for accessibility checks.', **pub)
SiteSettings.objects.create(owner=owner, profile=profile, show_social_links=False, show_resume=True, **pub)
asset = MediaAsset.objects.create(owner=owner, public_id='personal-brand/media/' + 'a' * 32,
    width=1200, height=800, format='png', size=1000, alt='Fixture image', caption='Fixture caption',
    credit='Fixture credit', visibility='public', checksum='a' * 64, upload_status='ready',
    resource_type='image', focal_x=0.35, focal_y=0.65)
MediaUsage.objects.create(asset=asset, content_type='core.siteprofile', object_id=profile.pk, role='portrait')

for kind, title, body in (
    ('chapter', 'Fixture chapter', 'Fixture chapter body.'),
    ('acknowledgement', 'Fixture acknowledgement', 'Fixture acknowledgement body.'),
    ('value', 'Fixture value', 'Fixture value body.'),
    ('mission', 'Fixture mission', 'Fixture mission body.'),
    ('vision', 'Fixture vision', 'Fixture vision body.'),
    ('philosophy', 'Fixture philosophy', 'Fixture philosophy body.'),
):
    IdentitySection.objects.create(owner=owner, profile=profile, kind=kind, slug=kind,
        title=title, body=body, is_private=False, **pub)
IdentitySection.objects.create(owner=owner, profile=profile, kind='milestone', slug='fixture-milestone',
    title='Fixture milestone', body='Fixture milestone body.', is_private=False,
    date_precision='year', year=2024, **pub)

organization = CareerOrganization.objects.create(owner=owner, profile=profile, name='Fixture Organisation',
    slug='fixture-organisation', website='https://example.com/organisation', **pub)
Education.objects.create(owner=owner, profile=profile, organization=organization, slug='fixture-degree',
    degree='Fixture degree', field_of_study='Fixture field', start_precision='year', start_year=2018,
    end_precision='year', end_year=2020, achievements=['Fixture achievement'], **pub)
Experience.objects.create(owner=owner, profile=profile, organization=organization, slug='fixture-role',
    role='Fixture role', summary='Fixture role summary.', start_precision='year', start_year=2021,
    is_current=True, achievements=['Fixture outcome'], **pub)
group = SkillGroup.objects.create(owner=owner, profile=profile, name='Fixture group', slug='fixture-group', **pub)
skill = Skill.objects.create(owner=owner, profile=profile, group=group, name='Fixture skill',
    slug='fixture-skill', is_featured=True, **pub)
credential = Credential.objects.create(owner=owner, profile=profile, organization=organization,
    issuer_name='Fixture issuer', title='Fixture credential', slug='fixture-credential',
    issued_precision='year', issued_year=2024, verification_status='verified',
    verified_url='https://example.com/credential', description='Fixture credential description.', **pub)
credential.skills.add(skill)

technology = Technology.objects.create(owner=owner, profile=profile, name='Fixture technology',
    slug='fixture-technology', **pub)
project = Project.objects.create(owner=owner, profile=profile, title='Fixture project', slug='fixture-project',
    category='Software', classification='software', summary='Fixture project summary.', role='Fixture role',
    problem='Fixture problem.', solution='Fixture solution.', architecture='Fixture architecture.',
    outcomes='Fixture outcomes.', lessons='Fixture lessons.', start_precision='year', start_year=2024,
    is_ongoing=True, featured=True, **pub)
project.technologies.add(technology)
ProjectSection.objects.create(owner=owner, project=project, kind='solution',
    slug='fixture-section', title='Fixture section', body='Fixture section body.', **pub)
ProjectMetric.objects.create(project=project, label='Fixture metric', value='42',
    evidence_note='Fixture evidence note.', claim_approved=True, position=1)
ProjectLink.objects.create(project=project, label='Fixture repository',
    url='https://example.com/repository', kind='repository', is_public=True, position=1)
ProjectMedia.objects.create(project=project, asset=asset, role='gallery', caption='Fixture project image',
    position=1)
MediaUsage.objects.create(asset=asset, content_type='core.project', object_id=project.pk, role='cover')

category = Category.objects.create(owner=owner, profile=profile, name='Fixture category',
    slug='engineering', **pub)
tag = Tag.objects.create(owner=owner, profile=profile, name='Fixture topic', slug='fixture', **pub)
document = {'type': 'doc', 'content': [
    {'type': 'heading', 'attrs': {'level': 2}, 'content': [{'type': 'text', 'text': 'Fixture heading'}]},
    {'type': 'paragraph', 'content': [{'type': 'text', 'text': 'Fixture article body for keyboard and axe checks.'}]},
]}
derived = render_tiptap(document)
article = Article(owner=owner, profile=profile, author=owner, category=category, title='Fixture article',
    slug='fixture-article', subtitle='Fixture subtitle', excerpt='Fixture excerpt.',
    body=derived['body'], body_schema_version=1, plain_text=derived['plain_text'],
    safe_html=derived['safe_html'], reading_time=derived['reading_time'], headings=derived['headings'],
    featured=True, **pub)
article.clean()
article.save()
article.tags.add(tag)
Reference.objects.create(article=article, label='Fixture reference', url='https://example.com/reference',
    is_public=True, position=1)

album = Album.objects.create(owner=owner, profile=profile, name='Fixture album', slug='fixture-album', **pub)
gallery_category = GalleryCategory.objects.create(owner=owner, profile=profile, name='Fixture gallery category',
    slug='fixture-gallery-category', **pub)
gallery_tag = GalleryTag.objects.create(owner=owner, profile=profile, name='Fixture gallery tag',
    slug='fixture-gallery-tag', **pub)
entry = GalleryEntry.objects.create(owner=owner, profile=profile, asset=asset, album=album,
    category=gallery_category, title='Fixture photo', slug='fixture-photo', caption='Fixture caption',
    story='Fixture photo story.', alt='Fixture photo alt text', consent=True, featured=True, **pub)
entry.tags.add(gallery_tag)

initiative = Initiative.objects.create(owner=owner, profile=profile, title='Fixture initiative',
    slug='fixture-initiative', description='Fixture initiative description.',
    public_url='https://example.com/initiative', **pub)
Programme.objects.create(owner=owner, profile=profile, initiative=initiative, title='Fixture programme',
    slug='fixture-programme', description='Fixture programme description.', launch_date=date(2025, 1, 1),
    duration_weeks=6, areas=['Fixture area'], certificates=['Fixture certificate'], **pub)
TeachingResource.objects.create(owner=owner, profile=profile, title='Fixture teaching resource',
    slug='fixture-teaching', description='Fixture teaching description.', video_id='abcdefghijk',
    video_rights_approved=True, **pub)
SpeakingEvent.objects.create(owner=owner, profile=profile, title='Fixture speaking event',
    slug='fixture-speaking', description='Fixture speaking description.', location='Fixture city', **pub)
MediaAppearance.objects.create(owner=owner, profile=profile, title='Fixture media appearance',
    slug='fixture-media', description='Fixture media description.', outlet='Fixture outlet', **pub)
Influence.objects.create(owner=owner, profile=profile, name='Fixture influence', slug='fixture-influence',
    contribution='Fixture contribution.', category='Fixture category', public_url='https://example.com/influence',
    book_title='Fixture book', book_url='https://example.com/book', **pub)
Service.objects.create(owner=owner, profile=profile, name='Fixture service', slug='fixture-service',
    contribution='Fixture service contribution.', available=True,
    enquiry_url='https://example.com/enquiry', **pub)
print('phase28 fixture seeded')
`;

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
async function waitHttp(url, timeout = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return;
    } catch { /* process still starting */ }
    await sleep(250);
  }
  throw new Error(`Service did not become ready: ${new URL(url).port}`);
}
async function django(args) {
  const { stdout, stderr } = await execFileAsync(venvPython, ["manage.py", ...args], {
    cwd: backendDir,
    env: {
      ...process.env,
      DJANGO_SETTINGS_MODULE: "phase28_settings",
      PYTHONPATH: [fixtureDir, backendDir].join(path.delimiter),
      PYTHON_DOTENV_DISABLED: "1",
      PYTHONUNBUFFERED: "1",
      SECRET_KEY: "phase28-isolated-secret-only",
    },
    timeout: 120000,
    maxBuffer: 8 * 1024 * 1024,
  });
  return { stdout: stdout.trim(), stderr: stderr.trim() };
}
function requireCondition(condition, label) { if (!condition) throw new Error(label); }
function cookieValue(headers, name) {
  for (const cookie of headers.getSetCookie?.() ?? []) {
    const [pair] = cookie.split(";");
    const index = pair.indexOf("=");
    if (index > 0 && pair.slice(0, index).trim() === name) return pair.slice(index + 1);
  }
  return "";
}
async function adminCookies() {
  const csrfResponse = await fetch(`${origin}/api/admin/csrf`);
  const csrf = await csrfResponse.json();
  const csrfCookie = cookieValue(csrfResponse.headers, "admin_csrf");
  requireCondition(csrfCookie && csrf.token, "Admin CSRF fixture failed.");
  const loginResponse = await fetch(`${origin}/api/admin/login`, {
    method: "POST",
    headers: {
      origin,
      "content-type": "application/json",
      "x-csrf-token": csrf.token,
      cookie: `admin_csrf=${csrfCookie}`,
    },
    body: JSON.stringify({ username: "phase28-owner", password: "fixture-passphrase" }),
  });
  requireCondition(loginResponse.ok, `Admin fixture login failed: ${loginResponse.status}`);
  const access = cookieValue(loginResponse.headers, "admin_access");
  const refresh = cookieValue(loginResponse.headers, "admin_refresh");
  requireCondition(access && refresh, "Admin session cookies missing.");
  return { access, refresh };
}

await mkdir(screenshotDir, { recursive: true });
await rm(fixtureDb, { force: true });
await writeFile(settingsPath, settingsSource, "utf8");
await writeFile(seedPath, seedSource, "utf8");
console.log("fixture: isolated Django settings and seed written under /tmp/opencode");

const djangoServer = tracked(venvPython, ["manage.py", "runserver", `127.0.0.1:${djangoPort}`, "--noreload"], {
  cwd: backendDir,
  stdio: ["ignore", "pipe", "pipe"],
  env: {
    ...process.env,
    DJANGO_SETTINGS_MODULE: "phase28_settings",
    PYTHONPATH: [fixtureDir, backendDir].join(path.delimiter),
    PYTHON_DOTENV_DISABLED: "1",
    PYTHONUNBUFFERED: "1",
  },
});
djangoServer.stdout.on("data", () => {});
djangoServer.stderr.on("data", () => {});

const next = tracked("npm", ["run", "start", "--", "-p", String(nextPort)], {
  cwd: root,
  stdio: ["ignore", "pipe", "pipe"],
  env: {
    ...process.env,
    BACKEND_URL: djangoOrigin,
    NEXT_PUBLIC_SITE_URL: origin,
    NEXT_PUBLIC_MEDIA_CLOUD_NAME: "test-cloud",
    CLOUDINARY_CLOUD_NAME: "test-cloud",
    INTERNAL_AUTH_SECRET: "phase28-isolated-internal-only",
    SITE_PROFILE_SLUG: "fixture",
  },
});
next.stdout.on("data", () => {});
next.stderr.on("data", () => {});

let socket;
try {
  await django(["migrate", "--noinput"]);
  await django(["shell", "-c", `exec(open(${JSON.stringify(seedPath)}).read())`]);
  await Promise.all([waitHttp(`${djangoOrigin}/api/v1/health/live`), waitHttp(origin)]);
  console.log("fixture: migrations and synthetic content applied to disposable SQLite database");

  const session = await adminCookies();
  const chromeProfile = await mkdtemp(path.join(fixtureDir, "phase28-chrome-"));
  const chrome = tracked("google-chrome", [
    "--headless", "--disable-gpu", "--no-sandbox", "--no-first-run", "--remote-allow-origins=*",
    `--remote-debugging-port=${chromePort}`, `--user-data-dir=${chromeProfile}`, "about:blank",
  ], { stdio: ["ignore", "pipe", "pipe"] });
  chrome.stdout.on("data", () => {});
  chrome.stderr.on("data", () => {});
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try { if ((await fetch(`http://127.0.0.1:${chromePort}/json/version`)).ok) break; }
    catch { /* wait */ }
    await sleep(250);
  }
  let requestId = 0;
  const pending = new Map();
  async function connectTarget() {
    if (socket) socket.close();
    requestId = 0;
    pending.clear();
    const target = await (await fetch(`http://127.0.0.1:${chromePort}/json/new?about:blank`, { method: "PUT" })).json();
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && pending.has(message.id)) {
        const handlers = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) handlers.reject(new Error(message.error.message));
        else handlers.resolve(message.result);
      }
      if (message.method === "Fetch.requestPaused") {
        const { requestId: pausedId } = message.params;
        void send("Fetch.fulfillRequest", {
          requestId: pausedId,
          responseCode: 200,
          responseHeaders: [{ name: "Content-Type", value: "image/png" }],
          body: placeholderPng,
        }).catch(() => {});
      }
      if (message.method === "Runtime.exceptionThrown") {
        browserErrors.push(message.params.exceptionDetails?.text ?? "Uncaught browser exception");
      }
      if (message.method === "Log.entryAdded" && message.params.entry.level === "error"
          && message.params.entry.source !== "network") {
        browserErrors.push(message.params.entry.text);
      }
    });
  }
  function send(method, params = {}) {
    const id = ++requestId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 45000);
      pending.set(id, { resolve: (value) => { clearTimeout(timer); resolve(value); },
        reject: (error) => { clearTimeout(timer); reject(error); } });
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
    if (!ready) throw new Error(`Browser condition not met: ${expression}`);
  }
  async function hydrated() {
    await waitFor("!!document.querySelector('next-route-announcer')", 15000);
    await sleep(250);
  }
  async function viewport(width, height = 900) {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  }
  async function navigate(route) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        console.log(`navigate: ${route}`);
        await send("Page.navigate", { url: `${origin}${route}` });
        const deadline = Date.now() + 30000;
        let ready = false;
        while (Date.now() < deadline) {
          ready = await evaluate("document.readyState === 'complete' && !!document.body").catch(() => false);
          if (ready) break;
          await sleep(100);
        }
        if (!ready) throw new Error(`Navigation did not complete: ${route}`);
        await evaluate(`Promise.race([document.fonts.ready.then(() => true),
          new Promise(resolve => setTimeout(() => resolve(false), 2000))])`).catch(() => false);
        return;
      } catch (error) {
        if (attempt === 1) throw error;
        console.log(`retry navigation with a fresh target: ${route} (${error.message})`);
        await connectTarget();
        await prepareTarget();
      }
    }
  }
  async function axeRun() {
    const axeSource = await readFile(path.join(root, "node_modules/axe-core/axe.js"), "utf8");
    await evaluate(axeSource);
    return evaluate(`axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }
    }).then(result => ({
      violations: result.violations.map(item => ({ id: item.id, impact: item.impact, help: item.help,
        nodes: item.nodes.length, targets: item.nodes.slice(0, 3).map(node => node.target.join(' ')),
        summary: item.nodes[0]?.failureSummary ?? '' })),
      passes: result.passes.length,
      incomplete: result.incomplete.map(item => ({ id: item.id, nodes: item.nodes.length }))
    }))`);
  }
  async function routeAudit(route, width, theme = "light", reduced = false, runAxe = false) {
    await send("Emulation.setEmulatedMedia", { features: [
      { name: "prefers-color-scheme", value: theme },
      { name: "prefers-reduced-motion", value: reduced ? "reduce" : "no-preference" },
    ] });
    await viewport(width);
    await navigate(route);
    const layout = await evaluate(`(() => {
      const interactive = [...document.querySelectorAll('a,button,input,select,textarea,summary,[role="button"]')]
        .filter(el => {
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          return style.display !== 'none' && style.visibility !== 'hidden' && !el.closest('[hidden],[aria-hidden="true"]')
            && rect.width > 0 && rect.height > 0;
        });
      const smallAll = interactive.filter(el => {
        const rect = el.getBoundingClientRect();
        return rect.width < 44 || rect.height < 44;
      });
      const small = smallAll.slice(0, 8).map(el => ({
        tag: el.tagName.toLowerCase(),
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 48),
        className: String(el.className).slice(0, 80),
        width: Math.round(el.getBoundingClientRect().width),
        height: Math.round(el.getBoundingClientRect().height),
      }));
      const primarySelector = 'button,summary,input,select,textarea,[role="button"],a.ds-button,a.public-nav-link,a.public-wordmark,a.portfolio-chip,a.portfolio-card-link,a.certificate-card-link';
      const primarySmall = smallAll.filter(el => el.matches(primarySelector));
      const primarySmallSample = primarySmall.slice(0, 5).map(el => ({
        tag: el.tagName.toLowerCase(),
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 48),
        className: String(el.className).slice(0, 80),
        width: Math.round(el.getBoundingClientRect().width),
        height: Math.round(el.getBoundingClientRect().height),
      }));
      const overflowElements = [...document.querySelectorAll('body *')]
        .filter(el => { const rect = el.getBoundingClientRect(); return rect.width > 0 && rect.right > window.innerWidth + 1; })
        .slice(0, 6).map(el => ({
          tag: el.tagName.toLowerCase(), className: String(el.className).slice(0, 80),
          right: Math.round(el.getBoundingClientRect().right), width: Math.round(el.getBoundingClientRect().width),
        }));
      return {
        overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        overflowElements,
        h1: document.querySelectorAll('main h1').length,
        title: document.title,
        interactive: interactive.length,
        smallTargets: small,
        smallTargetCount: smallAll.length,
        primarySmallTargetCount: primarySmall.length,
        primarySmallTargets: primarySmallSample,
        darkBackground: getComputedStyle(document.body).backgroundColor,
      };
    })()`);
    const axe = runAxe ? await axeRun() : null;
    return { route, width, theme, reduced, layout, axe };
  }
  async function screenshot(name) {
    const image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    await writeFile(path.join(screenshotDir, name), Buffer.from(image.data, "base64"));
  }
  async function press(key, code, keyCode, modifiers = 0) {
    const text = key === "Enter" ? "\r" : key === " " ? " " : undefined;
    const params = { key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers,
      ...(text ? { text, unmodifiedText: text } : {}) };
    await send("Input.dispatchKeyEvent", { type: "keyDown", ...params });
    await send("Input.dispatchKeyEvent", { type: "keyUp", ...params });
  }
  async function focus(selector) {
    const found = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.focus(); return true; })()`);
    requireCondition(found, `Focus target missing: ${selector}`);
  }

  async function prepareTarget() {
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Log.enable");
    await send("Fetch.enable", { patterns: [
      { urlPattern: "*res.cloudinary.com/test-cloud*", requestStage: "Request" },
      { urlPattern: "*/_next/image*", requestStage: "Request" },
    ] });
    await send("Network.setCookie", { name: "admin_access", value: session.access, url: origin, httpOnly: true });
    await send("Network.setCookie", { name: "admin_refresh", value: session.refresh, url: origin, httpOnly: true });
    await send("Network.setCookie", { name: "admin_csrf", value: "fixture-csrf-not-used-by-get", url: origin, httpOnly: true });
    await send("Page.addScriptToEvaluateOnNewDocument", { source: `
      window.__phase28Perf = { lcp: 0, cls: 0, inp: 0 };
      try {
        new PerformanceObserver(list => { for (const entry of list.getEntries()) window.__phase28Perf.lcp = entry.startTime; })
          .observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver(list => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__phase28Perf.cls += entry.value; })
          .observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver(list => { for (const entry of list.getEntries()) window.__phase28Perf.inp = Math.max(window.__phase28Perf.inp, entry.duration); })
          .observe({ type: 'event', durationThreshold: 16, buffered: true });
      } catch {}
    ` });
  }
  await connectTarget();
  await prepareTarget();

  const results = {
    mode: baseline ? "baseline" : "final",
    generatedAt: new Date().toISOString(),
    routes: [],
    keyboard: {},
    performance: {},
    browserErrors,
  };
  for (const route of publicRoutes) {
    for (const width of widths) {
      const result = await routeAudit(route, width, "light", false, width === 390);
      results.routes.push(result);
      if (results.routes.length % 25 === 0) console.log(`audited ${results.routes.length} route/viewport combinations`);
      if (result.layout.overflow > 0) browserErrors.push(`overflow ${width}px ${route}: ${result.layout.overflow}`);
      if (result.layout.h1 !== 1) browserErrors.push(`h1 count ${result.layout.h1} ${width}px ${route}`);
    }
    await connectTarget();
    await prepareTarget();
  }
  for (const route of adminRoutes) {
    for (const width of widths) {
      const result = await routeAudit(route, width, "light", false, width === 390);
      results.routes.push(result);
      if (results.routes.length % 25 === 0) console.log(`audited ${results.routes.length} route/viewport combinations`);
      if (result.layout.overflow > 0) browserErrors.push(`overflow ${width}px ${route}: ${result.layout.overflow}`);
    }
    await connectTarget();
    await prepareTarget();
  }
  for (const route of ["/", "/gallery", "/admin/dashboard"]) {
    results.routes.push(await routeAudit(route, 390, "dark", true, true));
  }

  // Representative screenshots and reduced-motion evidence.
  await connectTarget();
  await prepareTarget();
  const shots = [
    ["/", 390, "home-390.png"], ["/", 1440, "home-1440.png"],
    ["/gallery", 390, "gallery-390.png"], ["/gallery", 1440, "gallery-1440.png"],
    ["/articles/fixture-article", 390, "article-390.png"],
    ["/portfolio/fixture-project", 768, "portfolio-768.png"],
    ["/admin/dashboard", 390, "studio-dashboard-390.png"],
    ["/admin/dashboard", 1440, "studio-dashboard-1440.png"],
    ["/admin/newsletter/settings", 768, "studio-newsletter-768.png"],
  ];
  for (const [route, width, name] of shots) {
    await send("Emulation.setEmulatedMedia", { features: [
      { name: "prefers-color-scheme", value: "light" },
      { name: "prefers-reduced-motion", value: "no-preference" },
    ] });
    await viewport(width, width < 500 ? 850 : 1000);
    await navigate(route);
    await screenshot(name);
  }
  await send("Emulation.setEmulatedMedia", { features: [
    { name: "prefers-color-scheme", value: "dark" },
    { name: "prefers-reduced-motion", value: "reduce" },
  ] });
  await viewport(390, 850);
  await navigate("/");
  await screenshot("home-dark-reduced-390.png");
  results.keyboard.darkReducedMotion = await evaluate(`(() => ({
    dark: matchMedia('(prefers-color-scheme: dark)').matches,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    transition: parseFloat(getComputedStyle(document.querySelector('.ds-button') || document.body).transitionDuration) || 0,
  }))()`);

  // Skip link, mobile menu, dialog focus containment and Escape restoration.
  await connectTarget();
  await prepareTarget();
  await send("Emulation.setEmulatedMedia", { features: [
    { name: "prefers-color-scheme", value: "light" },
    { name: "prefers-reduced-motion", value: "no-preference" },
  ] });
  await viewport(390, 850);
  await navigate("/");
  await hydrated();
  await press("Tab", "Tab", 9);
  results.keyboard.skipLink = await evaluate(`(() => {
    const active = document.activeElement;
    return { focused: active?.className?.includes('skip-link'), text: active?.textContent?.trim() };
  })()`);
  await viewport(390, 850);
  await navigate("/about");
  await hydrated();
  await focus(".public-mobile-nav summary");
  await press("Enter", "Enter", 13);
  results.keyboard.mobileMenuOpen = await evaluate("document.querySelector('.public-mobile-nav')?.open === true");
  await press("Escape", "Escape", 27);
  results.keyboard.mobileMenuClosed = await evaluate("document.querySelector('.public-mobile-nav')?.open === false");

  await navigate("/gallery");
  await hydrated();
  await waitFor("document.querySelector('.gallery-tile button') !== null");
  await focus(".gallery-tile button");
  await press("Enter", "Enter", 13);
  await waitFor("document.querySelector('dialog[open]') !== null");
  results.keyboard.galleryDialog = await evaluate(`(() => {
    const dialog = document.querySelector('dialog[open]');
    const active = document.activeElement;
    return { open: !!dialog, focusInside: !!dialog && dialog.contains(active),
      labelled: !!dialog && (!!dialog.getAttribute('aria-labelledby') || !!dialog.getAttribute('aria-label')) };
  })()`);
  await press("Escape", "Escape", 27);
  results.keyboard.galleryEscape = await evaluate(`(() => ({
    closed: document.querySelector('dialog[open]') === null,
    focusRestored: !!document.activeElement && document.activeElement.matches('.gallery-tile button'),
  }))()`);

  await navigate("/certifications");
  await hydrated();
  await focus(".certificate-card button");
  await press("Enter", "Enter", 13);
  await waitFor("document.querySelector('dialog[open]') !== null");
  results.keyboard.certificateDialog = await evaluate(`(() => {
    const dialog = document.querySelector('dialog[open]');
    const active = document.activeElement;
    return { open: !!dialog, focusInside: !!dialog && dialog.contains(active),
      labelled: !!dialog && (!!dialog.getAttribute('aria-labelledby') || !!dialog.getAttribute('aria-label')) };
  })()`);
  await press("Escape", "Escape", 27);
  results.keyboard.certificateEscape = await evaluate(`(() => ({
    closed: document.querySelector('dialog[open]') === null,
    focusRestored: !!document.activeElement && document.activeElement.matches('.certificate-card button'),
  }))()`);

  await viewport(1440, 900);
  await navigate("/about");
  await hydrated();
  await focus(".public-header-actions button");
  await press("Enter", "Enter", 13);
  await waitFor("document.querySelector('dialog[open]') !== null");
  results.keyboard.searchDialog = await evaluate(`(() => {
    const dialog = document.querySelector('dialog[open]');
    const active = document.activeElement;
    return { open: !!dialog, focusInside: !!dialog && dialog.contains(active),
      labelled: !!dialog && (!!dialog.getAttribute('aria-labelledby') || !!dialog.getAttribute('aria-label')) };
  })()`);
  await press("Escape", "Escape", 27);
  results.keyboard.searchEscape = await evaluate(`(() => ({
    closed: document.querySelector('dialog[open]') === null,
    focusRestored: !!document.activeElement && !!document.activeElement.closest('.public-header-actions'),
  }))()`);

  // CWV-like observations on a representative route; not lab-guide certification.
  await viewport(390, 850);
  await navigate("/");
  await hydrated();
  await press("Tab", "Tab", 9);
  await sleep(300);
  results.performance.home = await evaluate(`(() => {
    const nav = performance.getEntriesByType('navigation')[0] || {};
    return { lcpMs: Math.round(window.__phase28Perf?.lcp || 0), cls: Number((window.__phase28Perf?.cls || 0).toFixed(4)),
      inpMs: Math.round(window.__phase28Perf?.inp || 0), domContentLoadedMs: Math.round(nav.domContentLoadedEventEnd || 0),
      transferSize: nav.transferSize || 0 };
  })()`);

  if (!results.keyboard.skipLink.focused) browserErrors.push("skip link did not receive focus on first Tab");
  if (!results.keyboard.mobileMenuOpen || !results.keyboard.mobileMenuClosed) browserErrors.push("mobile menu keyboard open/close failed");
  for (const key of ["galleryDialog", "certificateDialog", "searchDialog"]) {
    const item = results.keyboard[key];
    if (!item?.open || !item.focusInside || !item.labelled) browserErrors.push(`${key} focus/label check failed`);
  }
  for (const key of ["galleryEscape", "certificateEscape", "searchEscape"]) {
    const item = results.keyboard[key];
    if (!item?.closed || !item.focusRestored) browserErrors.push(`${key} focus restoration failed`);
  }
  for (const item of results.routes) {
    for (const violation of item.axe?.violations ?? []) {
      browserErrors.push(`axe ${item.route} ${item.width}px ${item.theme}: ${violation.id} (${violation.nodes} nodes)`);
    }
  }
  results.browserErrors = [...new Set(browserErrors)];
  await writeFile(resultsPath, JSON.stringify(results, null, 2), "utf8");
  const violations = results.routes.reduce((total, item) => total + (item.axe?.violations.length ?? 0), 0);
  const overflows = results.routes.filter((item) => item.layout.overflow > 0).length;
  const smallTargets = results.routes.reduce((total, item) => total + (item.layout.smallTargetCount ?? 0), 0);
  console.log(`axe routes=${results.routes.length} violations=${violations} overflows=${overflows} smallTargets=${smallTargets}`);
  console.log(`keyboard=${JSON.stringify(results.keyboard)}`);
  console.log(`performance=${JSON.stringify(results.performance)} results=${resultsPath}`);
  socket.close();
} finally {
  cleanup();
}
