// Isolated public reading fixture. No owner content is used.
import { createServer } from "node:http";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import path from "node:path";

const port = 14006;
const chromePort = 14007;
const screenshotDir = process.env.NEWSLETTER_SCREENSHOT_DIR ?? "../report/assets/phase-20d";
const placeholderPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const cloud = "test-cloud";
const published = { status: "published", approved: true, publish_at: "2020-01-01T00:00:00Z" };
const categories = [
  { slug: "essays", name: "Essays", description: "Isolated category", position: 0 },
  { slug: "notes", name: "Field notes", description: "Isolated category", position: 1 },
];
const tags = [{ slug: "django", name: "Django" }, { slug: "security", name: "Security" }];
const cover = {
  url: `https://res.cloudinary.com/${cloud}/image/upload/personal-brand/media/${'a'.repeat(32)}.png`,
  alt: "Isolated fixture cover", width: 1200, height: 800, caption: "Fixture caption", credit: "Fixture source",
};
const articles = [
  {
    slug: "featured-article", title: "Featured fixture article", subtitle: "Illustrative subtitle",
    excerpt: "Fixture article body <script>not-executed</script> escaped by the renderer.",
    category: categories[0], tags: [tags[0]], published_at: published.publish_at, reading_time: 1,
    featured: true, featured_order: 1, cover,
  },
  {
    slug: "second-article", title: "Second fixture article", subtitle: "Another illustrative subtitle",
    excerpt: "A second isolated article body for grid verification.",
    category: categories[1], tags: [tags[1]], published_at: published.publish_at, reading_time: 2,
    featured: false, featured_order: 0, cover: null,
  },
  {
    slug: "third-article", title: "Third fixture article", subtitle: "Third illustrative subtitle",
    excerpt: "A third isolated article body for responsive verification.",
    category: categories[0], tags: [], published_at: published.publish_at, reading_time: 1,
    featured: false, featured_order: 0, cover: null,
  },
];
const draft = { ...articles[0], slug: "draft-article", title: "Draft fixture article", cover: null };
const adminArticles = articles.map((article, index) => ({
  id: index + 1, profile: 1, title: article.title, subtitle: article.subtitle, excerpt: article.excerpt,
  slug: article.slug, category: index + 1, tags: [index + 1], author: 1, attached_cover_asset_id: null,
  body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Fixture body. <script>not-executed</script>" }] }] },
  body_schema_version: 1, plain_text: "Fixture body. <script>not-executed</script>",
  safe_html: "<p>Fixture body.</p>", reading_time: article.reading_time,
  headings: [{ level: 2, text: "Fixture heading", id: "fixture-heading" }],
  meta_title: "", meta_description: "", canonical_url: "", noindex: false, featured: article.featured,
  featured_order: article.featured_order, private_note: "PRIVATE FIXTURE NOTE", ...published,
  revision: 1, updated_at: "2020-01-01T00:00:00Z", references: [],
}));
const adminCategories = categories.map((item, index) => ({ ...item, id: index + 1, profile: 1, status: "published", approved: true, publish_at: published.publish_at, revision: 1 }));
const adminTags = tags.map((item, index) => ({ ...item, id: index + 1, profile: 1, description: "", position: index, status: "published", approved: true, publish_at: published.publish_at, revision: 1 }));
const profiles = [{ id: 1, slug: "fixture", display_name: "Fixture profile", status: "published", approved: true, publish_at: published.publish_at, revision: 1 }];
const fixtureRevisions = [{ id: 1, revision: 1, event: "created", created_at: "2020-01-01T00:00:00Z",
  title: "Featured fixture article", slug: "featured-article", actor: "Fixture editor" }];

function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function bodyText(node) {
  if (!node || typeof node !== "object") return "";
  if (node.type === "text") return String(node.text ?? "");
  if (node.type === "image") return String(node.attrs?.alt ?? node.attrs?.caption ?? "");
  if (node.type === "attachment") return String(node.attrs?.label ?? "");
  if (node.type === "youtubeVideo") return String(node.attrs?.caption ?? "");
  return (node.content ?? []).map(bodyText).join("");
}

function previewPayload(source) {
  const text = bodyText(source.body ?? { type: "doc", content: [] });
  return {
    title: source.title ?? "", subtitle: source.subtitle ?? "", excerpt: source.excerpt ?? "",
    safe_html: `<p>${escapeHtml(text)}</p>`, plain_text: text, reading_time: 1, headings: [],
    references: [], published_at: source.publish_at ?? null, status: source.status ?? "draft",
    approved: !!source.approved,
  };
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
}

function writingPayload(url) {
  const category = url.searchParams.get("category") ?? "";
  const tag = url.searchParams.get("tag") ?? "";
  const search = url.searchParams.get("search") ?? "";
  const filtered = articles.filter((item) => {
    if (category && item.category.slug !== category) return false;
    if (tag && !item.tags.some((entry) => entry.slug === tag)) return false;
    if (search && !`${item.title} ${item.excerpt} ${item.slug}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });
  return {
    slug: "fixture", display_name: "Fixture profile", headline: "Illustrative writing fixture",
    navigation: ["portfolio", "writing"], categories, tags, article_count: articles.length,
    active_category: category, active_tag: tag, search, articles: filtered,
  };
}

const campaigns = [];
const backend = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const json = (data, status = 200, headers = {}) => {
    res.writeHead(status, { "Content-Type": "application/json", ...headers });
    res.end(JSON.stringify(data));
  };
  if (url.pathname === "/api/v1/public/site-settings/fixture") {
    return json({ slug: "fixture", display_name: "Fixture profile", navigation: ["portfolio", "writing"], social_links: [] });
  }
  if (url.pathname === "/api/v1/public/contact" && req.method === "POST") {
    const payload = await readJson(req);
    if (!payload.consent || !payload.submission_key) return json({}, 400);
    return json({ accepted: true }, 202);
  }
  if (url.pathname === "/api/v1/public/newsletter/subscribe" && req.method === "POST") {
    const payload = await readJson(req);
    return payload.consent && payload.email ? json({ accepted: true }, 202) : json({}, 400);
  }
  if (url.pathname === "/api/v1/public/homepage") return json({
    name: "Fixture profile", headline: "Fixture brand statement", bio: "Approved fixture biography.",
    portrait: { url: cover.url, alt: "Fixture portrait", width: 1200, height: 800, focal_x: 0.3, focal_y: 0.6 },
    projects: [{ title: "Fixture featured work", slug: "fixture-project", description: "Approved project fixture.", image: null }],
    articles: [{ title: "Fixture featured writing", slug: "featured-article", description: "Approved writing fixture.", image: null }],
    photos: [{ title: "Fixture photo", slug: "fixture-photo", description: "Approved image fixture.",
      image: { url: cover.url, alt: "Fixture image", width: 1200, height: 800, focal_x: 0.5, focal_y: 0.5 } }],
    initiatives: [{ title: "Fixture initiative", slug: "fixture-initiative", description: "Approved initiative fixture.", image: null }],
    programmes: [], milestones: [{ title: "Fixture milestone", body: "Approved milestone fixture.", year: 2020 }],
    philosophy: { title: "Fixture philosophy", body: "Approved philosophy fixture." }, enquiry_url: "https://example.com/enquiry",
  });
  if (url.pathname === "/api/v1/public/influences") return json({ results: [
    { name: "Fixture author", slug: "fixture-author", contribution: "Illustrative contribution.", category: "Books",
      public_url: "https://example.com/author", book_title: "Fixture book", book_url: "https://example.com/book", position: 0 },
  ] });
  if (url.pathname === "/api/v1/public/services") return json({ results: [
    { name: "Fixture service", slug: "fixture-service", contribution: "Illustrative service description.", category: "Advisory",
      public_url: "", enquiry_url: "https://example.com/enquiry", available: true, position: 0 },
    { name: "Unavailable fixture", slug: "unavailable", contribution: "Illustrative only.", category: "",
      public_url: "", enquiry_url: "", available: false, position: 1 },
  ] });
  if (url.pathname.startsWith("/api/v1/public/professional/")) {
    const kind = url.pathname.split("/").at(-1);
    if (kind === "media") return json({ results: [] });
    return json({ results: [{ title: `Fixture ${kind}`, slug: "fixture", description: "Illustrative approved fixture only.",
      start_date: "2026-02-01", end_date: "2026-02-02", public_url: "https://example.com/fixture",
      image: null, video_id: kind === "speaking" ? "dQw4w9WgXcQ" : "", attachment_url: null, metric: null,
      ...(kind === "programmes" ? { launch_date: "2025-01-01", duration_weeks: 18,
        areas: Array.from({ length: 9 }, (_, index) => `Fixture area ${index + 1}`),
        certificates: ["Fixture certificate A", "Fixture certificate B"] } : {}) }] });
  }
  if (url.pathname === "/api/v1/public/gallery") return json({
    entries: [{ slug: "fixture-photo", title: "Fixture photograph", alt: "Fixture image", caption: "Fixture caption",
      story: "Fixture image story", url: cover.url, width: 1200, height: 800, date_precision: "", date_year: null,
      date_month: null, date_day: null, location: "", credit: "" }],
    categories: [{ slug: "places", name: "Places" }], albums: [{ slug: "fixture-album", name: "Fixture album" }],
  });
  if (url.pathname === "/api/v1/public/gallery/fixture-photo") return json({
    slug: "fixture-photo", title: "Fixture photograph", alt: "Fixture image", caption: "Fixture caption",
    story: "Fixture image story", url: cover.url, width: 1200, height: 800, date_precision: "", date_year: null,
    date_month: null, date_day: null, location: "", credit: "",
  });
  if (url.pathname === "/api/v1/public/writing") return json(writingPayload(url));
  const archive = url.pathname.match(/^\/api\/v1\/public\/articles\/(category|tag)\/([a-z0-9-]+)$/);
  if (url.pathname === "/api/v1/public/articles" || archive) {
    if (archive && !(archive[1] === "category" ? categories : tags).some((item) => item.slug === archive[2])) return json({}, 404);
    const filtered = articles.filter((item) => !archive || (archive[1] === "category"
      ? item.category.slug === archive[2] : item.tags.some((tag) => tag.slug === archive[2])));
    return json({ count: filtered.length, page: 1, pages: 1, results: filtered, categories, tags });
  }
  const reading = url.pathname.match(/^\/api\/v1\/public\/articles\/([a-z0-9-]+)$/);
  if (reading) {
    const article = articles.find((item) => item.slug === reading[1]);
    if (!article) return json({}, 404);
    return json({ ...article, body: { type: "doc", content: [] }, body_schema_version: 1,
      safe_html: '<h2 id="fixture-heading">Fixture heading</h2><p>Server rendered article text &lt;script&gt;not-executed&lt;/script&gt;.</p><pre><code class="language-python">print("fixture")\n' + 'long_code_'.repeat(35) + '</code></pre><table><tbody><tr><td>' + 'wide_cell_'.repeat(30) + '</td></tr></tbody></table>',
      plain_text: "Server rendered article text", headings: [{ id: "fixture-heading", level: 2, text: "Fixture heading" }],
      references: [{ label: "Fixture source", url: "https://example.com/source", kind: "source", note: "" }],
      seo: { meta_title: "", meta_description: "", canonical_url: "", noindex: false }, author: "Fixture author", related: [articles[2]] });
  }
  if (url.pathname === "/api/v1/public/writing/taxonomy") {
    return json({ slug: "fixture", display_name: "Fixture profile", navigation: ["portfolio", "writing"],
      categories, tags, article_count: articles.length });
  }
  const publicArticle = url.pathname.match(/^\/api\/v1\/public\/writing\/([a-z0-9-]+)$/);
  if (publicArticle) {
    const article = [...articles, draft].find((item) => item.slug === publicArticle[1]);
    if (!article) return json({ detail: "Not found." }, 404);
    return json({ ...article, body: { type: "doc", content: [] }, body_schema_version: 1,
      safe_html: "<p>Fixture &lt;script&gt;not-executed&lt;/script&gt; body.</p>", plain_text: "Fixture body.",
      headings: [], references: [], seo: { meta_title: "", meta_description: "", canonical_url: "", noindex: false },
      author: "Fixture author" });
  }
  if (req.headers.authorization !== "Bearer isolated-session") {
    res.writeHead(403); res.end(); return;
  }
  if (url.pathname === "/api/v1/admin/auth/me") return json({ username: "isolated-admin" });
  if (url.pathname === "/api/v1/admin/newsletter/subscribers") return json({ results: [], page: 1, pages: 1, filtered_count: 0,
    counts: { total: 0, confirmed: 0, pending: 0, unsubscribed: 0, suppressed: 0 }, growth: [] });
  if (url.pathname === "/api/v1/admin/newsletter/campaigns") {
    if (req.method === "POST") {
      const data = await readJson(req);
      const campaign = { ...data, id: campaigns.length + 1, revision: 1, status: "draft", updated_at: "2026-01-01T00:00:00Z" };
      campaigns.push(campaign);
      return json(campaign, 201);
    }
    return json({ results: campaigns });
  }
  const newsletterDetail = url.pathname.match(/^\/api\/v1\/admin\/newsletter\/campaigns\/(\d+)(\/action)?$/);
  if (newsletterDetail) {
    const item = campaigns.find((entry) => entry.id === Number(newsletterDetail[1]));
    if (!item) return json({}, 404);
    if (newsletterDetail[2]) return json({ preview: { html: `<p>${item.body}</p>`, text: item.body, subject: item.subject },
      title: item.title, preview_text: item.preview_text, sender: "Fixture", configured: false, recipient_count: 0, status: item.status, deliveries: {} });
    if (req.method === "PATCH") {
      const data = await readJson(req);
      if (data.expected_revision !== item.revision) return json({}, 409);
      Object.assign(item, data, { revision: item.revision + 1 });
    }
    return json(item);
  }
  if (url.pathname === "/api/v1/admin/profiles") return json({ count: profiles.length, page: 1, page_size: 20, results: profiles });
  if (url.pathname === "/api/v1/admin/writing/categories") return json({ results: adminCategories });
  if (url.pathname === "/api/v1/admin/writing/tags") return json({ results: adminTags });
  if (url.pathname === "/api/v1/admin/writing/articles") {
    const status = url.searchParams.get("status") ?? "";
    const category = url.searchParams.get("category") ?? "";
    const tag = url.searchParams.get("tag") ?? "";
    const search = url.searchParams.get("search") ?? "";
    const results = adminArticles.filter((item) => {
      if (status && item.status !== status) return false;
      if (category && item.slug !== category) return false;
      if (tag && item.slug !== tag) return false;
      if (search && !item.title.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
    return json({ count: results.length, page: 1, page_size: 20, pages: 1, results });
  }
  if (url.pathname === "/api/v1/admin/media") return json({ results: [{ id: 42, alt: "Fixture image", caption: "",
    credit: "", visibility: "public", upload_status: "ready", width: 1200, height: 800, focal_x: 0.5, focal_y: 0.5,
    url: cover.url, usage_count: 0 }] });
  const adminArticle = url.pathname.match(/^\/api\/v1\/admin\/writing\/articles\/(\d+)$/);
  if (adminArticle) {
    const item = adminArticles.find((entry) => entry.id === Number(adminArticle[1]));
    if (!item) return json({ detail: "Not found." }, 404);
    if (req.method === "PATCH" || req.method === "POST") {
      Object.assign(item, await readJson(req), { revision: item.revision + 1 });
    }
    return json(item);
  }
  const workflow = url.pathname.match(/^\/api\/v1\/admin\/writing\/articles\/(\d+)\/(preview|draft|publish|autosave|revisions|restore)$/);
  if (workflow) {
    const item = adminArticles.find((entry) => entry.id === Number(workflow[1]));
    if (!item) return json({ detail: "Not found." }, 404);
    const action = workflow[2];
    if (action === "preview") {
      const source = req.method === "POST" ? await readJson(req) : item;
      const headers = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" };
      return json(previewPayload(source), 200, headers);
    }
    if (action === "revisions") return json({ results: fixtureRevisions });
    const payload = await readJson(req);
    if (payload.expected_revision !== item.revision) return json({ detail: "Conflict." }, 409);
    if (action === "restore") {
      const revision = fixtureRevisions.at(-1);
      item.title = revision.title;
      item.body = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: bodyText({ content: [] }) || revision.title }] }] };
    } else {
      Object.assign(item, payload);
      if (payload.title) item.title = payload.title;
      if (payload.body) item.plain_text = bodyText(payload.body);
      if (action === "draft") Object.assign(item, { status: "draft", approved: false, publish_at: null });
      if (action === "publish") Object.assign(item, { status: "published", approved: true });
    }
    item.revision += 1;
    fixtureRevisions.push({ id: fixtureRevisions.length + 1, revision: item.revision, event: action,
      created_at: "2020-01-01T00:00:00Z", title: item.title, slug: item.slug, actor: "Fixture editor" });
    return json(item);
  }
  res.writeHead(404); res.end();
});
backend.listen(0, "127.0.0.1");
await once(backend, "listening");
const next = spawn("npm", ["run", "start", "--", "-p", String(port)], {
  cwd: process.cwd(), detached: true, stdio: ["ignore", "pipe", "pipe"],
  env: { ...process.env, BACKEND_URL: `http://127.0.0.1:${backend.address().port}`, INTERNAL_AUTH_SECRET: "isolated-mock-only",
    NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${port}`, NEWSLETTER_PRIVACY_URL: "https://example.com/privacy", SITE_PROFILE_SLUG: "fixture", CLOUDINARY_CLOUD_NAME: cloud },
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

async function captureBrowser() {
  const profile = await mkdtemp("/tmp/opencode/article-chrome-");
  const chrome = spawn("google-chrome", ["--headless", "--disable-gpu", "--no-sandbox", "--no-first-run",
    "--remote-allow-origins=*", `--remote-debugging-port=${chromePort}`, `--user-data-dir=${profile}`, "about:blank"],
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
      if (data.method === "Fetch.requestPaused") {
        const { requestId, request } = data.params;
        const fixtureImage = request.url.includes("/_next/image") || request.url.includes(`res.cloudinary.com/${cloud}`);
        void send(fixtureImage ? "Fetch.fulfillRequest" : "Fetch.continueRequest", fixtureImage ? {
          requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "image/png" }], body: placeholderPng,
        } : { requestId }).catch((error) => { if (!error.message.includes("Invalid InterceptionId")) throw error; });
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
    async function waitFor(expression, timeout = 12000) {
      const ready = await evaluate(`new Promise(resolve => {
        const start = performance.now();
        function frame() {
          if (${expression}) return resolve(true);
          if (performance.now() - start > ${timeout}) return resolve(false);
          requestAnimationFrame(frame);
        }
        frame();
      })`);
      if (!ready) throw new Error(`Browser condition not met: ${expression}`);
    }
    async function press(keyName, code, keyCode, modifiers = 0) {
      const params = { key: keyName, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers };
      await send("Input.dispatchKeyEvent", { type: "keyDown", ...params });
      await send("Input.dispatchKeyEvent", { type: "keyUp", ...params });
    }
    async function clickTestId(testId) {
      await evaluate(`document.querySelector('[data-testid=${JSON.stringify(testId)}]')?.click()`);
    }
    async function screenshot(file) {
      const image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      await writeFile(path.resolve(screenshotDir, file), Buffer.from(image.data, "base64"));
    }
    async function navigate(route, marker) {
      const loaded = event("Page.loadEventFired");
      await send("Page.navigate", { url: `http://127.0.0.1:${port}${route}` });
      await loaded;
      const ready = await evaluate(`new Promise(resolve => {
        const start = performance.now();
        function frame() {
          if (document.body.innerText.includes(${JSON.stringify(marker)})) return resolve(true);
          if (performance.now() - start > 12000) return resolve(false);
          requestAnimationFrame(frame);
        }
        frame();
      })`);
      if (!ready) throw new Error(`Missing browser marker: ${marker}`);
    }
    async function shot(route, width, height, marker, file) {
      await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
      await navigate(route, marker);
      if (await evaluate("document.documentElement.scrollWidth > innerWidth")) throw new Error(`Overflow at ${width} on ${route}`);
      const image = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      await writeFile(path.resolve(screenshotDir, file), Buffer.from(image.data, "base64"));
    }
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Network.enable");
    await send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
    await shot("/newsletter", 1440, 1000, "Newsletter", "newsletter-desktop.png");
    await shot("/newsletter", 768, 1000, "Newsletter", "newsletter-tablet.png");
    await shot("/newsletter", 390, 900, "Newsletter", "newsletter-mobile.png");
    if (!await evaluate("!!document.querySelector('main input[type=email]') && !!document.querySelector('main input[type=checkbox][required]')")) throw new Error("Newsletter form missing");
    const newsletterResult = await evaluate(`fetch('/api/newsletter/subscribe', { method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({email: 'fixture@example.com', consent: true}) }).then(r => r.status)`);
    if (newsletterResult !== 202) throw new Error("Newsletter fixture submission failed");
    await shot("/contact", 1440, 1000, "Send a message", "contact-desktop.png");
    await shot("/contact", 390, 900, "Send a message", "contact-mobile.png");
    if (!await evaluate("document.querySelectorAll('main h1').length === 1 && !!document.querySelector('input[name=email]')")) throw new Error("Contact form accessibility missing");
    const submitResult = await evaluate(`fetch('/api/contact', { method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({submission_key: '00000000-0000-4000-8000-000000000001', name: 'Fixture', email: 'fixture@example.com',
        subject: 'Fixture subject', message: 'Fixture message only.', consent: true, website: ''}) }).then(r => r.status)`);
    if (submitResult !== 202) throw new Error('Contact BFF fixture submission failed');
    await shot("/", 1440, 1000, "Fixture brand statement", "homepage-desktop.png");
    await shot("/", 390, 900, "Fixture brand statement", "homepage-mobile.png");
    if (!await evaluate("document.querySelectorAll('main h1').length === 1 && !!document.querySelector('.home-portrait img[width][height]')")) throw new Error("Homepage heading or image dimensions missing");
    if (!await evaluate("document.querySelector('.home-portrait img').getAttribute('fetchpriority') === 'high'")) throw new Error("Portrait is not prioritised");
    await evaluate("document.querySelector('.home-actions a').focus()");
    if (!await evaluate("document.activeElement === document.querySelector('.home-actions a')")) throw new Error("Homepage link not keyboard focusable");
    await shot("/influences", 1440, 1000, "Fixture author", "influences-desktop.png");
    await shot("/influences", 390, 900, "Fixture book", "influences-mobile.png");
    if (!await evaluate("document.querySelectorAll('main h1').length === 1 && !!document.querySelector('a[href=\"https://example.com/book\"]')")) throw new Error("Influence heading or book link missing");
    await shot("/services", 1440, 1000, "Fixture service", "services-desktop.png");
    await shot("/services", 390, 900, "Fixture service", "services-mobile.png");
    if (!await evaluate("document.querySelectorAll('main h1').length === 1 && document.querySelectorAll('a[href=\"https://example.com/enquiry\"]').length === 1")) throw new Error("Service heading or enquiry link missing");
    await shot("/initiatives", 1440, 1000, "Fixture programmes", "initiatives-desktop.png");
    await shot("/teaching", 390, 900, "Fixture programmes", "teaching-mobile.png");
    await shot("/speaking", 390, 900, "Fixture speaking", "speaking-mobile.png");
    if (await evaluate("!!document.querySelector('iframe')")) throw new Error("Video loaded before consent");
    await evaluate("[...document.querySelectorAll('button')].find(item => item.textContent.includes('Load video from YouTube')).click()");
    await waitFor("!!document.querySelector('iframe[src^=\"https://www.youtube-nocookie.com/embed/\"]')");
    await shot("/media", 390, 900, "No approved public content is available yet", "media-empty-mobile.png");
    await shot("/gallery", 1440, 1000, "Fixture photograph", "gallery-desktop.png");
    await shot("/gallery", 390, 900, "Fixture photograph", "gallery-mobile.png");
    await evaluate("document.querySelector('button[aria-label=\"Open Fixture photograph\"]').click()");
    await waitFor("document.querySelector('dialog[open]') !== null");
    await press("Tab", "Tab", 9);
    if (!await evaluate("document.querySelector('dialog[open]').contains(document.activeElement)")) throw new Error("Lightbox focus escaped");
    await press("Escape", "Escape", 27);
    await waitFor("!document.querySelector('dialog[open]')");
    await shot("/gallery/fixture-photo", 390, 900, "Fixture image story", "gallery-detail-mobile.png");
    await shot("/articles", 1440, 1000, "Featured fixture article", "articles-desktop.png");
    await shot("/articles", 390, 900, "Featured fixture article", "articles-mobile.png");
    await shot("/articles/featured-article", 1440, 1000, "Server rendered article text", "article-desktop.png");
    await shot("/articles/featured-article", 390, 900, "Server rendered article text", "article-mobile.png");
    if (!await evaluate("!!document.querySelector('.article-prose pre .hljs-built_in') && !!document.querySelector('.article-toc-mobile')")) throw new Error("Code highlighting or mobile TOC missing");
    if (!await evaluate("document.querySelectorAll('main h1').length === 1 && !!document.querySelector('a[href=\"#fixture-heading\"]')")) throw new Error("Heading or table of contents missing");
    if (!await evaluate("document.querySelector('.article-prose pre').scrollWidth > document.querySelector('.article-prose pre').clientWidth")) throw new Error("Code block did not contain its overflow");
    await evaluate(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.fixtureCopied = value; } } })`);
    await evaluate("[...document.querySelectorAll('button')].find(button => button.textContent === 'Copy link').click()");
    await waitFor("document.body.innerText.includes('Link copied.')");
    if (!await evaluate(`window.fixtureCopied === 'http://127.0.0.1:${port}/articles/featured-article'`)) throw new Error("Share URL incorrect");
    await shot("/articles/category/essays", 390, 900, "Category: Essays", "category-mobile.png");
    await shot("/articles/tag/django", 390, 900, "Tag: Django", "tag-mobile.png");
    await shot("/writing", 1440, 1000, "Essays and notes", "writing-desktop.png");
    await shot("/writing", 390, 900, "Essays and notes", "writing-mobile.png");
    await send("Network.setCookie", { name: "admin_access", value: "isolated-session", url: `http://127.0.0.1:${port}`, httpOnly: true });
    await shot("/admin/newsletter", 1440, 1000, "Campaign drafts", "editor-desktop.png");
    await waitFor("!!document.querySelector('[data-testid=article-body-editor]')");
    await evaluate(`(() => { const field = [...document.querySelectorAll('label')].find(x => x.textContent.startsWith('Subject')).querySelector('input');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'Browser fixture subject');
      field.dispatchEvent(new Event('input', {bubbles:true})); })()`);
    await evaluate("document.querySelector('[data-testid=article-body-editor]').focus()");
    await send("Input.insertText", { text: "Browser fixture newsletter body" });
    await evaluate("document.querySelector('[data-testid=editor-bold]').click()");
    await send("Input.insertText", { text: ' Bold fixture' });
    await evaluate("[...document.querySelectorAll('button')].find(x => x.textContent === 'Insert image').click()");
    await waitFor("!!document.querySelector('dialog[open] button') && document.querySelector('dialog[open]').innerText.includes('Select')");
    await evaluate("[...document.querySelector('dialog[open]').querySelectorAll('button')].find(x => x.textContent === 'Select').click()");
    await evaluate("[...document.querySelectorAll('button')].find(x => x.textContent === 'Save draft').click()");
    await waitFor("document.body.innerText.includes('Draft saved.')");
    await waitFor("[...document.querySelectorAll('button')].some(x => x.textContent === 'Preview and status')");
    await evaluate("[...document.querySelectorAll('button')].find(x => x.textContent === 'Edit').click()");
    await waitFor("document.querySelector('[data-testid=article-body-editor]').innerText.includes('Browser fixture')");
    if (!await evaluate("!!document.querySelector('[data-testid=article-body-editor] img')")) throw new Error("Saved newsletter image missing");
    await evaluate("[...document.querySelectorAll('button')].find(x => x.textContent === 'Preview and status').click()");
    await waitFor("!!document.querySelector('iframe[title=\"Desktop email preview\"]')");
    await screenshot("preview-desktop.png");
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: false });
    await screenshot("preview-mobile.png");
    await shot("/admin/newsletter", 768, 1000, "Campaign drafts", "editor-tablet.png");
    await shot("/admin/newsletter", 390, 900, "Campaign drafts", "editor-mobile.png");
    await shot("/admin/writing", 1440, 1000, "Manage editorial metadata", "writing-admin-list.png");
    await shot("/admin/writing/1", 1440, 1100, "Editorial content", "writing-admin-editor.png");
    await shot("/admin/writing/1", 390, 900, "Editorial content", "writing-admin-editor-mobile.png");
    await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
    await waitFor("!!document.querySelector('[data-testid=article-body-editor]')");
    const initialWordText = await evaluate("document.querySelector('[data-testid=word-count]').textContent");
    await evaluate("document.querySelector('[data-testid=article-body-editor]').focus()");
    await press("End", "End", 35);
    await send("Input.insertText", { text: " Keyboard fixture." });
    await waitFor(`document.querySelector('[data-testid=word-count]').textContent !== ${JSON.stringify(initialWordText)}`);
    await press("a", "KeyA", 65, 2);
    await press("b", "KeyB", 66, 2);
    await waitFor("document.querySelector('[data-testid=article-body-editor]').innerHTML.includes('<strong>')");
    await press("ArrowRight", "ArrowRight", 39);
    await waitFor("document.querySelector('[data-testid=autosave-status]').dataset.state === 'saved'", 9000);
    const autosaved = await (await fetch(`http://127.0.0.1:${backend.address().port}/api/v1/admin/writing/articles/1`, {
      headers: { Authorization: "Bearer isolated-session" },
    })).json();
    if (autosaved.revision <= 1 || !JSON.stringify(autosaved.body).includes("Keyboard fixture.")) {
      throw new Error("Editor autosave did not persist the keyboard edit");
    }
    await evaluate("document.querySelector('[data-testid=article-body-editor]').focus()");
    await press("End", "End", 35);
    adminArticles[0].revision += 1;
    await send("Input.insertText", { text: " Conflict fixture." });
    await waitFor("!!document.querySelector('[data-testid=conflict-banner]')", 9000);
    await screenshot("writing-admin-conflict.png");
    await clickTestId("conflict-use-server");
    await waitFor("!document.querySelector('[data-testid=conflict-banner]')");
    await waitFor("!!document.querySelector('[data-testid=preview-unsaved]')");
    await clickTestId("preview-unsaved");
    await waitFor("document.body.innerText.includes('Unsaved draft preview')");
    const previewHtml = await evaluate("document.querySelector('.studio-writing-preview').innerHTML");
    if (!previewHtml.includes("&lt;script&gt;") || previewHtml.includes("<script>")) {
      throw new Error("Unsaved preview did not escape rich text");
    }
    await screenshot("writing-admin-rich-editor.png");
    socket.close();
  } finally {
    if (chrome.pid) { try { process.kill(-chrome.pid, "SIGTERM"); } catch (error) { if (error.code !== "ESRCH") throw error; } }
  }
}

try {
  await waitOutput(next, "Ready");
  const homepage = await (await fetch(`http://127.0.0.1:${port}/`)).text();
  if (!homepage.includes("Fixture brand statement") || !homepage.includes("Fixture featured work") || homepage.includes("DRAFT PRIVATE")) throw new Error("Homepage raw HTML failed");
  const listing = await (await fetch(`http://127.0.0.1:${port}/writing`)).text();
  const readingHtml = await (await fetch(`http://127.0.0.1:${port}/articles/featured-article`)).text();
  if (!readingHtml.includes("Server rendered article text") || !readingHtml.includes("Fixture source") ||
      readingHtml.includes("Draft fixture article") || !readingHtml.includes('id="fixture-heading"')) {
    throw new Error("Public article raw HTML failed");
  }
  const missingHtml = await (await fetch(`http://127.0.0.1:${port}/articles/draft-article`)).text();
  if (missingHtml.includes("Draft fixture article") || !missingHtml.includes("Page not found")) throw new Error("Draft not-found failed");
  for (const marker of ["Essays and notes", "Featured fixture article", "Second fixture article", "Third fixture article",
    "Featured", "Cover withheld", "Essays", "Field notes", "Django", "Security", "3 public articles"]) {
    if (!listing.includes(marker)) throw new Error(`Missing writing marker: ${marker}`);
  }
  if (listing.includes("Draft fixture article") || listing.includes("<script>not-executed</script>")) {
    throw new Error("Draft or unsafe content rendered on the public writing page");
  }
  const filtered = await (await fetch(`http://127.0.0.1:${port}/writing?category=notes`)).text();
  if (!filtered.includes("Second fixture article") || filtered.includes("Featured fixture article")) throw new Error("Category filter failed");
  const empty = await (await fetch(`http://127.0.0.1:${port}/writing?tag=missing`)).text();
  if (!empty.includes("No public articles match these filters.")) throw new Error("Empty filter state missing");
  const taxonomy = await (await fetch(`http://127.0.0.1:${backend.address().port}/api/v1/public/writing/taxonomy`)).json();
  if (taxonomy.article_count !== 3 || taxonomy.categories.length !== 2 || taxonomy.tags.length !== 2) throw new Error("Taxonomy fixture invalid");
  const detail = await (await fetch(`http://127.0.0.1:${backend.address().port}/api/v1/public/writing/featured-article`)).json();
  if (!detail.safe_html.includes("&lt;script&gt;") || !detail.author) throw new Error("Article detail fixture invalid");
  const sitemap = await (await fetch(`http://127.0.0.1:${port}/sitemap.xml`)).text();
  if (!sitemap.includes("/writing")) throw new Error("Sitemap missing writing");
  if (sitemap.includes("/writing/featured-article")) throw new Error("Sitemap unexpectedly lists unimplemented article route");
  const studioPreview = await fetch(`http://127.0.0.1:${port}/api/studio/writing/articles/1/preview`, {
    headers: { Cookie: "admin_access=isolated-session" },
  });
  if (!studioPreview.ok || !studioPreview.headers.get("Cache-Control")?.includes("no-store") ||
      !studioPreview.headers.get("X-Robots-Tag")?.includes("noindex") ||
      studioPreview.headers.get("Referrer-Policy") !== "no-referrer") {
    throw new Error("Authenticated preview privacy headers missing");
  }
  await mkdir(path.resolve(screenshotDir), { recursive: true });
  await captureBrowser();
  console.log("Newsletter responsive screenshots, consent markup and BFF fixture submission verified; prior browser regressions passed.");
} finally {
  if (next.pid) { try { process.kill(-next.pid, "SIGTERM"); } catch (error) { if (error.code !== "ESRCH") throw error; } }
  backend.close();
}
