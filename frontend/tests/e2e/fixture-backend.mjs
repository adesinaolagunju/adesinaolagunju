// Phase 29 isolated fixture backend for Playwright. Synthetic in-memory data only.
// No production database, provider credentials, email, or uploaded media is used.
import { createServer } from "node:http";

const port = Number(process.env.E2E_BACKEND_PORT ?? 14201);
const published = { status: "published", publish_at: "2020-01-01T00:00:00Z" };
const image = (letter) => ({
  url: `https://res.cloudinary.com/test-cloud/image/upload/personal-brand/media/${letter.repeat(32)}.png`,
  alt: "Fixture image", width: 1200, height: 800, caption: "Fixture caption",
  credit: "Fixture source", role: "gallery", focal_x: 0.5, focal_y: 0.5,
});

const state = {
  submissions: [], searches: [],
  resumeEnabled: true,
  socialLinks: [],
  identity: [
    { id: 1, profile: 1, kind: "chapter", slug: "origins", title: "Fixture chapter", body: "Fixture chapter body.", position: 0, is_private: false, status: "published", revision: 1, date_precision: "", year: null, month: null, day: null },
    { id: 2, profile: 1, kind: "milestone", slug: "launch", title: "Fixture milestone", body: "Fixture milestone body.", position: 0, is_private: false, status: "published", revision: 1, date_precision: "year", year: 2020, month: null, day: null },
    { id: 3, profile: 1, kind: "philosophy", slug: "principles", title: "Fixture principle", body: "Fixture philosophy body.", position: 0, is_private: false, status: "published", revision: 1, date_precision: "", year: null, month: null, day: null },
    { id: 4, profile: 1, kind: "pillar", slug: "craft", title: "Fixture pillar", body: "Fixture pillar description.", position: 0, is_private: false, status: "published", revision: 1, date_precision: "", year: null, month: null, day: null },
    { id: 5, profile: 1, kind: "chapter", slug: "private-note", title: "PRIVATE CHAPTER", body: "SECRET IDENTITY BODY", position: 1, is_private: true, status: "published", revision: 1, date_precision: "", year: null, month: null, day: null },
  ],
  nextIdentityId: 10,
  audit: [{ id: "1", actor_username: "fixture-owner", action: "profile.updated", object_type: "profile", object_id: "1", timestamp: "2026-12-06T09:00:00Z", metadata: {} }],
  settings: { exists: true, revision: 1, show_social_links: true, show_resume: true, contact_email: "", show_contact_email: false,
    whatsapp_number: "", show_whatsapp: false, location: "", show_location: false },
  inbox: [
    { id: 1, enquiry_type: "web_project", name: "Ada Test", email: "ada@example.com", subject: "Project enquiry", message: "Hello, about a project.", status: "unread", delivery_state: "failed", created_at: "2026-01-02T10:00:00Z" },
    { id: 2, enquiry_type: "job", name: "Grace Test", email: "grace@example.com", subject: "Role question", message: "A question about the role.", status: "read", delivery_state: "sent", created_at: "2026-01-03T10:00:00Z" },
  ],
  // Technologies are skills (as in the backend): case studies and services link to these ids.
  career: { organizations: [], experiences: [], credentials: [], "skill-groups": [{ id: 1, profile: 1, name: "Stack", slug: "stack", position: 0, revision: 1, status: "published", publish_at: "2020-01-01T00:00:00Z" },
      { id: 2, profile: 1, name: "Platform", slug: "platform", position: 1, revision: 1, status: "published", publish_at: "2020-01-01T00:00:00Z" }],
    skills: [{ id: 1, profile: 1, group: 1, name: "Django", slug: "django", position: 0, revision: 1, status: "published", publish_at: "2020-01-01T00:00:00Z" },
      { id: 2, profile: 1, group: 1, name: "Next.js", slug: "nextjs", position: 1, revision: 1, status: "published", publish_at: "2020-01-01T00:00:00Z" }], nextId: 10,
    initiatives: [{ id: 1, revision: 1, profile: 1, slug: "fixture-initiative", title: "Fixture initiative", description: "Fixture initiative description.",
      start_date: null, end_date: null, public_url: "", image: null, video_id: "", attachment: null, video_rights_approved: false,
      attachment_rights_approved: false, metric_label: "", metric_value: "", metric_verified: false, stage: "experiment", status: "published",
      publish_at: "2020-01-01T00:00:00Z" }],
    programmes: [], teaching: [], speaking: [], media: [],
    services: [{ id: 1, revision: 1, profile: 1, slug: "fixture-service", name: "Fixture service", contribution: "Fixture service summary.",
      category: "Web", public_url: "", enquiry_url: "", available: true, position: 0, deliverables: "Fixture design\nFixture build",
      skills: [1, 2], related_projects: [1], enquiry_type: "mobile_app", status: "published", publish_at: "2020-01-01T00:00:00Z" }] },
  nextArticleId: 10, nextProjectId: 10, nextEntryId: 10, nextMediaId: 10,
  categories: [{ id: 1, slug: "essays", name: "Essays", description: "Fixture category", position: 0 }],
  tags: [{ id: 1, slug: "fixture", name: "Fixture", description: "", position: 0 }],
  albums: [{ id: 1, slug: "fixture-album", name: "Fixture album", description: "Fixture album description.", position: 0, status: "published", publish_at: "2020-01-01T00:00:00Z", revision: 1 }],
  profiles: [{ id: 1, slug: "fixture", display_name: "Fixture author", headline: "Fixture headline", bio: "Fixture biography.", ...published, revision: 1 }],
  articles: [{
    id: 1, profile: 1, title: "Fixture article", subtitle: "", excerpt: "Fixture excerpt.",
    slug: "fixture-article", category: 1, tags: [1], author: 1, attached_cover_asset_id: null,
    body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Fixture body." }] }] },
    body_schema_version: 1, plain_text: "Fixture body.", safe_html: "<p>Fixture body.</p>",
    reading_time: 1, headings: [], meta_title: "", meta_description: "", canonical_url: "",
    noindex: false, featured: false, featured_order: 0, private_note: "PRIVATE FIXTURE NOTE",
    ...published, revision: 1, updated_at: "2020-01-01T00:00:00Z", references: [],
  }],
  projects: [{
    id: 1, profile: 1, title: "Fixture project", slug: "fixture-project", categories: [2],
    summary: "Fixture project summary.", role: "Engineer", start_precision: "year", start_year: 2024,
    start_month: null, start_day: null, end_precision: "", end_year: null, end_month: null,
    end_day: null, is_ongoing: false, featured: false, featured_order: 0, technologies: [1],
    cover: null, problem: "Fixture problem.", solution: "Fixture solution.", architecture: "Fixture architecture.",
    outcomes: "Fixture outcomes.", lessons: "Fixture lessons.",
    sections: [{ kind: "architecture", slug: "architecture", title: "How it was built", body: "Fixture section.", position: 0 }],
    metrics: [{ label: "Latency", value: "120 ms", evidence_note: "Fixture evidence." }],
    links: [{ label: "Repository", url: "https://example.test/repository", kind: "repository" }],
    project_media: [], private_note: "PRIVATE FIXTURE NOTE", ...published, revision: 1,
  }],
  media: [{ id: 1, ...image("a"), public_id: "a".repeat(32), alt: "Fixture image", revision: 1, visibility: "public", upload_status: "ready", resource_type: "image", usage_count: 0, mime_type: "image/png", width: 1200, height: 800, size: 1024, created_at: "2020-01-01T00:00:00Z" }],
  galleryEntries: [{
    id: 1, profile: 1, asset: 1, title: "Fixture photograph", slug: "fixture-photograph",
    alt: "Fixture image", caption: "Fixture caption", story: "Fixture story", location: "", credit: "",
    album: 1, date_precision: "", date_year: null,
    date_month: null, date_day: null, featured: false, position: 0, ...published, revision: 1,
  }],
};

/** Plain text of a Tiptap document (the backend derives this from the body on save). */
function docText(node) {
  if (!node) return "";
  if (typeof node.text === "string") return node.text;
  return (node.content ?? []).map((child) => docText(child)).join(" ");
}

function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/** Public visibility: published and due (the backend filters on publish_at <= now as well). */
function isLive(item) {
  return item.status === "published" && (!item.publish_at || Date.parse(item.publish_at) <= Date.now());
}

// Phase 7c: the fixture article has real sections (contents, a captioned table, a code block) for the page checks.
state.articles[0].headings = [
  { level: 2, text: "Context", id: "context" },
  { level: 3, text: "Details", id: "details" },
  { level: 2, text: "Summary", id: "summary" },
];
state.articles[0].safe_html = [
  '<h2 id="context">Context</h2>',
  '<p>Fixture body.</p>',
  '<h3 id="details">Details</h3>',
  '<table><caption>Fixture figures</caption><thead><tr><th scope="col">Measure</th><th scope="col">Value</th></tr></thead>',
  '<tbody><tr><td>Items</td><td>3</td></tr></tbody></table>',
  '<pre><code>const total = 3;</code></pre>',
  '<h2 id="summary">Summary</h2>',
  '<p>Fixture summary paragraph.</p>',
].join("");

// Attention seeds: a scheduled article (published, publish time in the future) and a published article with a private cover.
state.articles.push({ ...state.articles[0], id: 2, title: "Scheduled fixture article", slug: "scheduled-fixture-article", status: "published",
  publish_at: "2099-01-01T00:00:00Z", revision: 1 });
state.articles.push({ ...state.articles[0], id: 3, title: "Private image fixture article", slug: "private-image-fixture-article", status: "published",
  cover: { url: null, alt: "Private image", width: 1, height: 1, caption: "", credit: "", visibility: "private" }, revision: 1 });

function json(res, data, status = 200, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers });
  res.end(JSON.stringify(data));
}

/** DELETE: removes the record when `permanent` is confirmed (204), otherwise archives it. */
async function deleteRecord(req, res, collection, item) {
  const body = await readBody(req);
  if (body.expected_revision && body.expected_revision !== item.revision) return json(res, { detail: "Conflict." }, 409);
  if (body.permanent && body.confirm) { collection.splice(collection.indexOf(item), 1); res.writeHead(204); return res.end(); }
  item.status = "archived"; item.revision += 1;
  return json(res, item);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  if ((req.headers["content-type"] ?? "").startsWith("application/json")) return JSON.parse(raw);
  return { raw };
}

/** A case study's category names: its skill groups, by id (as in the backend). */
function categoriesOf(ids) {
  return (ids ?? []).map((id) => state.career["skill-groups"].find((group) => group.id === id)?.name).filter(Boolean);
}

/** A case study's or service's technologies: published skills, by id. */
function technologiesOf(ids) {
  return (ids ?? []).map((id) => state.career.skills.find((skill) => skill.id === id))
    .filter((skill) => skill && isLive(skill)).map((skill) => ({ slug: skill.slug, name: skill.name, position: skill.position ?? 0 }));
}

/** Admin career records (organisations, experiences, credentials, skills). Archive is a status change, as in the backend. */
async function careerAdminRoute(req, res, name, id) {
  const collection = state.career[name];
  if (id === null && req.method === "GET") return json(res, page(collection.filter((item) => item.status !== "archived")));
  if (id === null && req.method === "POST") {
    const body = await readBody(req);
    // As in the backend: a new skill or skill group is published unless a status is sent.
    const defaults = name === "skills" || name === "skill-groups" ? { status: "published", publish_at: "2020-01-01T00:00:00Z" } : { status: "draft", publish_at: null };
    const item = { ...defaults, ...body, id: state.career.nextId++, revision: 1 };
    delete item.expected_revision;
    collection.push(item);
    return json(res, item, 201);
  }
  const item = collection.find((entry) => entry.id === id);
  if (!item) return json(res, { code: "not_found", message: "Not found.", fields: {}, error: { code: "not_found", message: "Not found.", fields: {} } }, 404);
  if (req.method === "PATCH") {
    const body = await readBody(req);
    // As in the backend: a career record's PATCH may not carry its profile at all; the other collections only
    // refuse a different one.
    const career = ["organizations", "experiences", "credentials", "skill-groups", "skills"].includes(name);
    if ("profile" in body && (career || body.profile !== item.profile)) {
      return json(res, { code: "validation", message: "Profile cannot be changed.", fields: {}, error: { code: "validation", message: "Profile cannot be changed.", fields: {} } }, 400);
    }
    if (body.expected_revision !== item.revision) {
      return json(res, { code: "conflict", message: "This item changed elsewhere.", fields: {}, error: { code: "conflict", message: "This item changed elsewhere.", fields: {} } }, 409);
    }
    Object.assign(item, body, { revision: item.revision + 1 });
    delete item.expected_revision;
    return json(res, item);
  }
  if (req.method === "DELETE") return deleteRecord(req, res, collection, item);
  return json(res, { detail: "Method not allowed." }, 405);
}

/** Published career records added to the public career payload. Unverified credential links are never sent. */
function careerPublicExtras() {
  const orgName = (id) => state.career.organizations.find((org) => org.id === id)?.name ?? null;
  const live = (item) => isLive(item);
  return {
    experiences: state.career.experiences.filter(live).map((item) => ({
      slug: item.slug, role: item.role, organization: orgName(item.organization) ?? item.organization_name ?? null,
      employment_type: item.employment_type ?? "", location: item.location ?? "", summary: item.summary ?? "",
      achievements: item.achievements ?? [], is_current: item.is_current === true, is_redacted: false, verified_url: null,
      skills: [], media: null, start_precision: item.start_precision ?? "", start_year: item.start_year ?? null,
      start_month: item.start_month ?? null, start_day: item.start_day ?? null, end_precision: "", end_year: null,
      end_month: null, end_day: null })),
    credentials: state.career.credentials.filter(live).map((item) => ({
      slug: item.slug, title: item.title, issuer: orgName(item.organization) ?? item.issuer_name ?? "",
      credential_type: item.credential_type ?? "", description: item.description ?? "", achievements: item.achievements ?? [],
      verification_status: item.verification_status, verified_url: item.verification_status === "verified" ? item.verified_url : null,
      issued_precision: "", issued_year: null, issued_month: null, issued_day: null, expires_precision: "", expires_year: null,
      expires_month: null, expires_day: null, skills: [], media: null })),
  };
}

function page(results) {
  return { count: results.length, page: 1, page_size: 20, pages: 1, results };
}

function publicArticle(item) {
  const topic = state.categories.find((entry) => entry.id === item.category) ?? null;
  return {
    slug: item.slug, title: item.title, subtitle: item.subtitle, excerpt: item.excerpt,
    topic, tags: (item.tags ?? []).map((id) => state.tags.find((tag) => tag.id === id)).filter(Boolean),
    published_at: item.publish_at, reading_time: item.reading_time, featured: item.featured,
    featured_order: item.featured_order, cover: null,
    body: item.body, body_schema_version: item.body_schema_version,
    safe_html: item.safe_html || `<p>${escapeHtml(item.plain_text)}</p>`,
    plain_text: item.plain_text, headings: item.headings ?? [], references: item.references ?? [],
    seo: { meta_title: item.meta_title, meta_description: item.meta_description, canonical_url: item.canonical_url, noindex: item.noindex },
    author: "Fixture author", related: [],
  };
}

function publicProject(item) {
  return {
    slug: item.slug, title: item.title, categories: categoriesOf(item.categories), summary: item.summary, role: item.role,
    start_precision: item.start_precision, start_year: item.start_year, start_month: item.start_month,
    start_day: item.start_day, end_precision: item.end_precision, end_year: item.end_year,
    end_month: item.end_month, end_day: item.end_day, is_ongoing: item.is_ongoing,
    featured: item.featured, featured_order: item.featured_order,
    technologies: technologiesOf(item.technologies),
    cover: item.cover,
    sections: (item.sections ?? []).filter((section) => section.status !== "draft").map((section) => ({
      kind: section.kind, slug: section.slug, title: section.title, body: section.body, position: section.position ?? 0 })),
  };
}

function projectDetail(item) {
  return {
    ...publicProject(item),
    problem: item.problem, solution: item.solution, architecture: item.architecture,
    outcomes: item.outcomes, lessons: item.lessons, sections: item.sections ?? [],
    metrics: item.metrics ?? [], links: item.links ?? [], media: item.project_media ?? [],
    related_projects: state.projects.filter((entry) => entry.slug !== item.slug).map(publicProject).slice(0, 3),
  };
}

function assetIsPublic(entry) {
  const asset = state.media.find((item) => item.id === entry.asset);
  return !asset || asset.visibility === "public";
}

function publicEntry(entry) {
  const asset = state.media.find((item) => item.id === entry.asset);
  const album = state.albums.find((item) => item.id === entry.album);
  return {
    slug: entry.slug, title: entry.title, alt: entry.alt, caption: entry.caption, story: entry.story,
    url: asset?.url ?? image("b").url, width: asset?.width ?? 1200, height: asset?.height ?? 800,
    album: album ? { name: album.name, slug: album.slug } : null,
    date_precision: entry.date_precision ?? "", date_year: entry.date_year ?? null,
    date_month: entry.date_month ?? null, date_day: entry.date_day ?? null,
    location: entry.location, credit: entry.credit,
  };
}

// Outage simulation for public reads: "503" answers 503 for every public route; "reset" drops the socket.
const outage = { mode: "off" };
// Zero-items mode: public listings return no items (the backend answers, but nothing is published).
const emptyLists = { enabled: false };

const pristine = structuredClone(state);

const backend = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  const pathname = url.pathname;

  // Playwright starts a fresh fixture for every run; this restores the initial state inside a run too.
  if (pathname === "/__fixture/reset" && req.method === "POST") {
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, structuredClone(pristine));
    outage.mode = "off";
    emptyLists.enabled = false;
    return json(res, { reset: true });
  }
  if (pathname === "/api/v1/health/ready") return json(res, { status: "ready" });
  if (pathname === "/__fixture/resume" && req.method === "POST") {
    const body = await readBody(req);
    state.resumeEnabled = body.enabled === true;
    return json(res, { enabled: state.resumeEnabled });
  }

  if (pathname === "/__fixture/empty" && req.method === "POST") {
    const body = await readBody(req);
    emptyLists.enabled = body.enabled === true;
    return json(res, { enabled: emptyLists.enabled });
  }
  if (pathname === "/__fixture/outage" && req.method === "POST") {
    const body = await readBody(req);
    if (!["off", "503", "reset"].includes(body.mode)) return json(res, { detail: "Invalid mode." }, 400);
    outage.mode = body.mode;
    return json(res, { mode: outage.mode });
  }
  if (outage.mode !== "off" && pathname.startsWith("/api/v1/public/")) {
    if (outage.mode === "reset") { req.socket.destroy(); return; }
    return json(res, { detail: "Fixture outage." }, 503);
  }
  if (pathname.startsWith("/api/v1/public/") && state.profiles[0]?.status !== "published") return json(res, { detail: "Not found." }, 404);
  if (pathname === "/health") return json(res, { ok: true });
  if (pathname === "/__e2e/state") return json(res, state);

  if (pathname === "/api/v1/admin/auth/login" && req.method === "POST") {
    const body = await readBody(req);
    // Synthetic cold-start path: a correct first sign-in that takes longer than
    // the old 5-second BFF budget. Used by the slow-sign-in regression test.
    if (body.username === "fixture-slow-admin" && body.password === "fixture-passphrase") {
      await new Promise((resolve) => setTimeout(resolve, 6_000));
      return json(res, { access: "fixture-access", refresh: "fixture-refresh" });
    }
    if (body.username !== "fixture-admin" || body.password !== "fixture-passphrase") {
      return json(res, { detail: "Invalid credentials." }, 401);
    }
    return json(res, { access: "fixture-access", refresh: "fixture-refresh" });
  }
  if (pathname === "/api/v1/admin/auth/refresh") return json(res, { access: "fixture-access", refresh: "fixture-refresh" });
  if (pathname === "/api/v1/admin/auth/me") {
    if (req.headers.authorization !== "Bearer fixture-access") return json(res, { detail: "Unauthorized." }, 401);
    return json(res, { username: "fixture-admin" });
  }
  if (pathname.startsWith("/api/v1/admin/auth/")) return json(res, { ok: true });

  if (pathname === "/api/v1/public/site-settings/fixture") {
    return json(res, {
      slug: "fixture", display_name: "Fixture author", headline: "Fixture headline",
      navigation: ["about", "work", "insights", "gallery", "experience", "initiatives", "services", "contact"],
      social_links: [{ label: "Fixture social", url: "https://example.test/profile" }],
    });
  }
  if (pathname === "/api/v1/public/profiles/fixture") {
    return json(res, { slug: "fixture", display_name: "Fixture author", headline: "Fixture headline", bio: "Fixture biography." });
  }
  if (pathname === "/api/v1/public/identity/fixture") {
    const sections = state.identity.filter((item) => isLive(item) && !item.is_private).map((item) => ({
      kind: item.kind, slug: item.slug, title: item.title, body: item.body, position: item.position,
      date_precision: item.date_precision, year: item.year, month: item.month, day: item.day }));
    return json(res, { display_name: "Fixture author", headline: "Fixture headline", bio: "Fixture biography.", portrait: null, sections });
  }
  if (pathname.match(/^\/api\/v1\/admin\/editorial\/services(?:\/\d+)?$/)) {
    const serviceId = pathname.match(/\/(\d+)$/);
    return careerAdminRoute(req, res, "services", serviceId ? Number(serviceId[1]) : null);
  }
  const contactAdmin = pathname.match(/^\/api\/v1\/admin\/contact\/messages(?:\/(\d+)(\/retry)?)?$/);
  if (contactAdmin) {
    const id = contactAdmin[1] ? Number(contactAdmin[1]) : null;
    if (id === null && req.method === "GET") return json(res, page(state.inbox));
    const item = state.inbox.find((entry) => entry.id === id);
    if (!item) return json(res, { detail: "Not found." }, 404);
    if (contactAdmin[2] && req.method === "POST") { item.delivery_state = "sent"; return json(res, item); }
    if (req.method === "PATCH") { const body = await readBody(req); if (body.status) item.status = body.status; return json(res, item); }
    if (req.method === "DELETE") { state.inbox = state.inbox.filter((entry) => entry.id !== id); return json(res, { deleted: true }); }
    return json(res, { detail: "Method not allowed." }, 405);
  }
  if (pathname === "/api/v1/admin/profiles/1/settings") {
    if (req.method === "GET") return json(res, state.settings);
    if (req.method === "POST") {
      const body = await readBody(req);
      if (body.expected_revision !== state.settings.revision) {
        return json(res, { code: "conflict", message: "This item changed elsewhere.", fields: {}, error: { code: "conflict", message: "This item changed elsewhere.", fields: {} } }, 409);
      }
      const fields = { ...body };
      delete fields.expected_revision;
      Object.assign(state.settings, fields, { revision: state.settings.revision + 1 });
      return json(res, state.settings);
    }
    return json(res, { detail: "Method not allowed." }, 405);
  }
  const professionalAdmin = pathname.match(/^\/api\/v1\/admin\/professional\/(initiatives|programmes|teaching|speaking|media)(?:\/(\d+))?$/);
  if (professionalAdmin) return careerAdminRoute(req, res, professionalAdmin[1], professionalAdmin[2] ? Number(professionalAdmin[2]) : null);
  const careerAdmin = pathname.match(/^\/api\/v1\/admin\/career\/(organizations|experiences|credentials|skill-groups|skills)(?:\/(\d+))?$/);
  if (careerAdmin) return careerAdminRoute(req, res, careerAdmin[1], careerAdmin[2] ? Number(careerAdmin[2]) : null);
  if (pathname === "/api/v1/public/career/fixture") {
    const blank = { start_precision: "", start_year: null, start_month: null, start_day: null, end_precision: "", end_year: null,
      end_month: null, end_day: null, verified_url: null, skills: [], media: null };
    return json(res, { slug: "fixture", display_name: "Fixture author", headline: "Fixture headline", navigation: ["experience", "education", "skills", "certifications", ...(state.settings.show_resume ? ["resume"] : [])],
      experiences: [...careerPublicExtras().experiences,
        { slug: "fixture-role", role: "Fixture engineer", organization: "Fixture organisation", employment_type: "", location: "",
          summary: "Fixture role summary.", achievements: [], is_current: false, is_redacted: false, ...blank, start_precision: "year", start_year: 2020 },
        { slug: "confidential-role", role: "Confidential role", organization: null, employment_type: "", location: null,
          summary: "", achievements: [], is_current: false, is_redacted: true, ...blank },
      ],
      education: [{ slug: "fixture-degree", degree: "Fixture degree", field_of_study: "Fixture field", organization: "Fixture university",
        location: "", summary: "", achievements: [], is_current: false, start_precision: "", start_year: null, start_month: null,
        start_day: null, end_precision: "", end_year: null, end_month: null, end_day: null, verified_url: "", media: null }],
      skill_groups: [], credentials: [...careerPublicExtras().credentials, { slug: "fixture-cert", title: "Fixture certificate", issuer: "Fixture issuer", credential_type: "",
        description: "", achievements: [], verification_status: "unverified", verified_url: null, issued_precision: "", issued_year: null,
        issued_month: null, issued_day: null, expires_precision: "", expires_year: null, expires_month: null, expires_day: null,
        skills: [], media: null }] });
  }
  if (pathname === "/api/v1/public/resume/fixture") {
    return json(res, { display_name: "Fixture author", headline: "Fixture headline", bio: "Fixture biography.", organizations: [], education: [], experiences: [], skill_groups: [], skills: [], credentials: [] });
  }
  if (pathname === "/api/v1/public/homepage") {
    return json(res, {
      name: "Fixture author", headline: "Fixture headline", bio: "Fixture biography.", portrait: null,
      projects: state.projects.slice(0, 3).map((item) => ({
        title: item.title, slug: item.slug, description: item.summary, image: null, work_type: item.work_type ?? "independent" })),
      articles: state.articles.filter((item) => isLive(item)).slice(0, 3).map((item) => ({
        title: item.title, slug: item.slug, description: item.excerpt, image: null, published_at: item.publish_at ?? null, reading_time: 4 })),
      photos: state.galleryEntries.filter((entry) => isLive(entry) && assetIsPublic(entry)).map(publicEntry).slice(0, 3),
      initiatives: state.career.initiatives.filter((item) => isLive(item)).map((item) => ({
        title: item.title, slug: item.slug, description: item.description, image: null, stage: item.stage })),
      programmes: [], milestones: [{ title: "Fixture milestone", body: "Fixture milestone body.", year: 2020 }], philosophy: null, enquiry_url: "/contact",
      brand_statement: ["Engineer.", "Writer.", "Teacher."],
      highlights: ["Built three products", "Shipped two public services", "Taught a cohort of students", "Published a series of essays"],
      closing_invitation: "",
      pillars: [{ title: "Craft", body: "Careful work, done in the open." }],
    });
  }
  const archive = pathname.match(/^\/api\/v1\/public\/articles\/(topic|tag)\/([a-z0-9-]+)$/);
  if (pathname === "/api/v1/public/articles" || archive) {
    let items = state.articles.filter((item) => isLive(item));
    if (emptyLists.enabled) items = [];
    if (archive?.[1] === "topic") items = items.filter((item) => state.categories.find((c) => c.id === item.category)?.slug === archive[2]);
    if (archive?.[1] === "tag") items = items.filter((item) => item.tags.some((id) => state.tags.find((tag) => tag.id === id)?.slug === archive[2]));
    return json(res, { ...page(items.map(publicArticle)), topics: state.categories, tags: state.tags });
  }
  if (pathname === "/api/v1/public/articles/index") {
    const published = emptyLists.enabled ? [] : state.articles.filter((item) => isLive(item)).map(publicArticle);
    return json(res, { results: published.slice(0, 500), topics: state.categories, tags: state.tags });
  }
  const articleDetail = pathname.match(/^\/api\/v1\/public\/articles\/([a-z0-9-]+)$/);
  if (articleDetail) {
    const item = state.articles.find((entry) => entry.slug === articleDetail[1] && isLive(entry));
    return item ? json(res, publicArticle(item)) : json(res, { detail: "Not found." }, 404);
  }
  if (pathname === "/api/v1/public/gallery") {
    return json(res, {
      entries: emptyLists.enabled ? [] : state.galleryEntries.filter((entry) => isLive(entry) && assetIsPublic(entry)).map(publicEntry),
      albums: state.albums.filter((album) => isLive(album)).map((album) => ({ slug: album.slug, name: album.name })),
    });
  }
  if (pathname === "/api/v1/public/gallery/albums") {
    return json(res, state.albums.filter((album) => isLive(album) && state.galleryEntries.some((entry) => entry.album === album.id && isLive(entry) && assetIsPublic(entry)))
      .map((album) => ({ slug: album.slug, name: album.name, description: album.description, position: album.position })));
  }
  const albumDetail = pathname.match(/^\/api\/v1\/public\/gallery\/albums\/([a-z0-9-]+)$/);
  if (albumDetail) {
    const album = state.albums.find((item) => item.slug === albumDetail[1] && isLive(item));
    const entries = album ? state.galleryEntries.filter((entry) => entry.album === album.id && isLive(entry) && assetIsPublic(entry)).map(publicEntry) : [];
    if (!album || entries.length === 0) return json(res, { detail: "Not found." }, 404);
    return json(res, { album: { slug: album.slug, name: album.name, description: album.description, position: album.position }, entries });
  }
  const galleryDetail = pathname.match(/^\/api\/v1\/public\/gallery\/([a-z0-9-]+)$/);
  if (galleryDetail) {
    const entry = state.galleryEntries.find((item) => item.slug === galleryDetail[1] && isLive(item) && assetIsPublic(item));
    return entry ? json(res, publicEntry(entry)) : json(res, { detail: "Not found." }, 404);
  }
  if (pathname === "/api/v1/public/portfolio") {
    const category = url.searchParams.get("category") ?? "";
    const technology = url.searchParams.get("technology") ?? "";
    let projects = state.projects.filter((item) => isLive(item));
    if (category) projects = projects.filter((item) => categoriesOf(item.categories).includes(category));
    const live = state.projects.filter((item) => isLive(item));
    if (technology) projects = projects.filter((item) => technologiesOf(item.technologies).some((tech) => tech.slug === technology));
    return json(res, {
      slug: "fixture", display_name: "Fixture author", headline: "Fixture portfolio",
      navigation: ["work"], categories: [...new Set(live.flatMap((item) => categoriesOf(item.categories)))].sort(),
      technologies: [...new Map(live.flatMap((item) => technologiesOf(item.technologies)).map((tech) => [tech.slug, tech])).values()],
      active_category: category, active_technology: technology, projects: projects.map(publicProject),
    });
  }
  const portfolioDetail = pathname.match(/^\/api\/v1\/public\/portfolio\/([a-z0-9-]+)$/);
  if (portfolioDetail) {
    const item = state.projects.find((entry) => entry.slug === portfolioDetail[1] && isLive(entry));
    return item ? json(res, projectDetail(item)) : json(res, { detail: "Not found." }, 404);
  }
  if (pathname === "/api/v1/public/search") {
    const query = (url.searchParams.get("q") ?? "").toLowerCase();
    state.searches.push(query);
    const results = [
      ...state.articles.filter((item) => isLive(item) && `${item.title} ${item.excerpt}`.toLowerCase().includes(query))
        .map((item) => ({ group: "Writing", title: item.title, snippet: item.excerpt, url: `/insights/${item.slug}` })),
      ...state.projects.filter((item) => isLive(item) && `${item.title} ${item.summary}`.toLowerCase().includes(query))
        .map((item) => ({ group: "Portfolio", title: item.title, snippet: item.summary, url: `/work/${item.slug}` })),
    ].slice(0, 20);
    return json(res, { query, page: 1, page_size: 20, count: results.length, results });
  }
  if (pathname === "/api/v1/public/privacy") {
    return json(res, { analytics_enabled: true, analytics_configured: true, collection_active: true, analytics_retention_days: 365,
      audit_retention_days: 365, external_analytics_enabled: false, external_provider: "", updated_at: "2026-01-01T00:00:00Z",
      data_categories: ["aggregate_page_counts", "sanitized_admin_action_records"],
      not_collected: ["ip_address", "user_agent", "cookies", "device_fingerprint", "raw_request_bodies"] });
  }
  if (pathname === "/api/v1/public/influences") {
    return json(res, { results: [{ name: "Fixture influence", slug: "fixture-influence", contribution: "Fixture contribution.",
      category: "", public_url: "", book_title: "", book_url: "", position: 0 }] });
  }
  if (pathname === "/api/v1/public/services") {
    // Published services come from the admin state. Related case studies are published projects with the same ids.
    return json(res, { results: state.career.services.filter((item) => isLive(item)).map((item) => ({
      name: item.name, slug: item.slug, summary: item.contribution, category: item.category, public_url: item.public_url,
      enquiry_url: item.enquiry_url, available: item.available, position: item.position,
      deliverables: String(item.deliverables).split("\n").filter(Boolean), technologies: technologiesOf(item.skills).map((tech) => tech.name),
      related_projects: (item.related_projects ?? []).map((id) => state.projects.find((project) => project.id === id)).filter(Boolean)
        .map((project) => ({ title: project.title, slug: project.slug })),
      enquiry_type: item.enquiry_type })) });
  }
  const professional = pathname.match(/^\/api\/v1\/public\/professional\/([a-z-]+)$/);
  if (professional) {
    if (professional[1] !== "initiatives") return json(res, { results: [] });
    // Published initiatives come from the admin state, so a stage change in the editor shows here.
    return json(res, { results: state.career.initiatives.filter((item) => isLive(item)).map((item) => ({
      title: item.title, slug: item.slug, description: item.description, start_date: item.start_date, end_date: item.end_date,
      public_url: item.public_url, image: null, video_id: item.video_id, attachment_url: null,
      metric: item.metric_label ? { label: item.metric_label, value: item.metric_value } : null, stage: item.stage })) });
  }
  if (pathname === "/api/v1/public/structured-identity/fixture") {
    return json(res, { slug: "fixture", name: "Fixture author", headline: "Fixture headline", description: "Fixture biography.",
      same_as: [], education: [], credentials: [], works: [], experience: [], initiatives: [], skills: [],
      portrait: null, contact_email: "" });
  }
  if (pathname === "/api/v1/public/discovery/fixture") {
    const origin = "http://127.0.0.1:14200";
    const records = [
      ...state.albums.filter((album) => isLive(album) && state.galleryEntries.some((entry) => entry.album === album.id && isLive(entry))).map((album) => ({
        id: `album-${album.id}`, kind: "album", title: album.name, summary: album.description, url: `${origin}/gallery/albums/${album.slug}`,
        published: "2026-01-01T00:00:00Z", updated: "2026-01-01T00:00:00Z", image: null, author: null })),
      ...state.categories.filter((topic) => state.articles.some((item) => isLive(item) && item.category === topic.id)).map((topic) => ({
        id: `topic-${topic.id}`, kind: "topic", title: topic.name, summary: topic.description, url: `${origin}/topics/${topic.slug}`,
        published: "2026-01-01T00:00:00Z", updated: "2026-01-01T00:00:00Z", image: null, author: null })),
      ...state.articles.filter((item) => isLive(item)).map((item) => ({
        id: `article-${item.id}`, kind: "article", title: item.title, summary: item.excerpt, url: `${origin}/insights/${item.slug}`,
        published: item.publish_at ?? item.updated_at, updated: item.updated_at, image: null, author: "Fixture author" })),
      ...state.projects.filter((item) => isLive(item)).map((item) => ({
        id: `project-${item.id}`, kind: "project", title: item.title, summary: item.summary, url: `${origin}/work/${item.slug}`,
        published: item.publish_at ?? "2026-01-01T00:00:00Z", updated: "2026-01-01T00:00:00Z", image: null, author: null })),
      ...state.galleryEntries.filter((item) => isLive(item)).map((item) => ({
        id: `gallery-${item.id}`, kind: "gallery", title: item.title, summary: item.caption, url: `${origin}/gallery/${item.slug}`,
        published: item.publish_at ?? "2026-01-01T00:00:00Z", updated: "2026-01-01T00:00:00Z", image: null, author: null })),
    ];
    const latest = [...records.map((record) => record.updated), "2026-01-01T00:00:00Z"].sort().pop();
    return json(res, { profile: { name: "Fixture author", headline: "Fixture headline", bio: "Fixture biography.", url: origin, updated: latest }, records });
  }
  if (pathname.startsWith("/api/v1/public/resume/fixture/pdf")) {
    if (!state.resumeEnabled) return json(res, { detail: "Not found." }, 404);
    res.writeHead(200, { "Content-Type": "application/pdf" }); res.end("%PDF-1.4 fixture");
    return;
  }

  if (pathname.startsWith("/api/v1/public/contact") && req.method === "POST") {
    const body = await readBody(req);
    state.submissions.push(body);
    return json(res, { accepted: true }, 202);
  }
  if (pathname.startsWith("/api/v1/admin/")) {
    if (req.headers.authorization !== "Bearer fixture-access") return json(res, { detail: "Unauthorized." }, 401);
  }
  if (pathname === "/api/v1/admin/overview") {
    return json(res, {
      counts: {
        profiles: { draft: 0, published: state.profiles.length, archived: 0 },
        settings: { draft: 0, published: 1, archived: 0 },
        social_links: { draft: 0, published: 1, archived: 0 },
      },
      media_count: state.media.length,
      recent_profiles: state.profiles.map((profile) => ({
        id: profile.id, display_name: profile.display_name, slug: profile.slug,
        status: profile.status, revision: profile.revision, updated_at: "2020-01-01T00:00:00Z",
      })),
      activity: [],
    });
  }
  if (pathname === "/api/v1/admin/profiles") {
    return req.method === "POST" ? json(res, { ...state.profiles[0], id: state.profiles.length + 1 }, 201) : json(res, page(state.profiles.map(({ id, slug, display_name, status, revision }) => ({ id, slug, display_name, status, revision }))));
  }
  const profileDetail = pathname.match(/^\/api\/v1\/admin\/profiles\/(\d+)$/);
  if (profileDetail) {
    const item = state.profiles.find((entry) => entry.id === Number(profileDetail[1]));
    if (!item) return json(res, { detail: "Not found." }, 404);
    if (req.method === "PATCH" || req.method === "POST") {
      const body = await readBody(req);
      if (body.expected_revision !== undefined && body.expected_revision !== item.revision) return json(res, { detail: "Conflict." }, 409);
      for (const key of ["status", "display_name", "headline", "bio", "brand_statement", "highlights", "closing_invitation", "publish_at", "slug"]) if (key in body) item[key] = body[key];
      item.revision += 1;
    }
    return json(res, item);
  }

  // Phase 6a: the Needs attention list, computed from the fixture content (same reasons as the backend).
  if (pathname === "/api/v1/admin/audit") return json(res, { count: state.audit.length, page: 1, page_size: 20, results: state.audit });
  if (pathname === "/api/v1/admin/attention") {
    const items = [];
    const profile = state.profiles[0];
    if (profile && profile.status !== "published") items.push({ kind: "site", id: profile.id, title: profile.display_name, reason_code: "site_offline", reason_text: "Your site is offline, so nothing is public.", fix_url: "/admin/dashboard" });
    for (const article of state.articles.filter((entry) => entry.status === "published")) {
      if (!article.cover) items.push({ kind: "article", id: article.id, title: article.title, reason_code: "missing_cover", reason_text: "Add a cover image. It is used for social and search previews.", fix_url: `/admin/insights/${article.id}` });
      if (!article.excerpt) items.push({ kind: "article", id: article.id, title: article.title, reason_code: "missing_excerpt", reason_text: "Add an excerpt. It appears in search results and link previews.", fix_url: `/admin/insights/${article.id}` });
      if (!article.meta_description) items.push({ kind: "article", id: article.id, title: article.title, reason_code: "missing_meta_description", reason_text: "Add a meta description. It shapes the search result text.", fix_url: `/admin/insights/${article.id}` });
    }
    const counts = {};
    // Scheduled: published with a future publish time. Private image: published with a private cover (same rules as the backend).
    for (const article of state.articles.filter((entry) => entry.status === "published" && entry.publish_at && Date.parse(entry.publish_at) > Date.now())) {
      items.push({ kind: "article", id: article.id, title: article.title, reason_code: "scheduled", reason_text: "Goes live on a later date.", fix_url: `/admin/insights/${article.id}` });
    }
    for (const article of state.articles.filter((entry) => entry.status === "published" && entry.cover && entry.cover.visibility === "private")) {
      items.push({ kind: "article", id: article.id, title: article.title, reason_code: "private_media_in_use", reason_text: "Uses a private image, so the image will not show.", fix_url: `/admin/insights/${article.id}` });
    }
    for (const reason of ["site_offline", "scheduled", "private_media_in_use", "missing_excerpt", "missing_meta_description", "missing_cover", "hidden_credential_link", "contact_delivery_failed"]) {
      counts[reason] = items.filter((item) => item.reason_code === reason).length;
    }
    return json(res, { items, counts });
  }

  // Phase 6a: identity sections (the Profile page) and social links.
  if (pathname === "/api/v1/admin/identity" && req.method === "GET") return json(res, { ...page(state.identity), results: state.identity });
  if (pathname === "/api/v1/admin/identity" && req.method === "POST") {
    const body = await readBody(req);
    const item = { ...body, id: state.nextIdentityId++, revision: 1, position: state.identity.length, is_private: body.is_private !== false,
      status: body.status ?? "draft", date_precision: "", year: null, month: null, day: null };
    state.identity.push(item);
    return json(res, item, 201);
  }
  if (pathname === "/api/v1/admin/identity/reorder") return json(res, { ok: true });
  const identityDetail = pathname.match(/^\/api\/v1\/admin\/identity\/(\d+)$/);
  if (identityDetail) {
    const item = state.identity.find((entry) => entry.id === Number(identityDetail[1]));
    if (!item) return json(res, { detail: "Not found." }, 404);
    if (req.method === "DELETE") { state.identity = state.identity.filter((entry) => entry !== item); return json(res, {}, 204); }
    if (req.method === "PATCH") {
      const body = await readBody(req);
      // As in the backend: a section's profile and kind are fixed once it exists.
      if ("profile" in body || "kind" in body) {
        return json(res, { error: { code: "validation", message: "Profile and kind cannot be changed.", fields: {} } }, 400);
      }
      if (body.expected_revision !== undefined && body.expected_revision !== item.revision) return json(res, { detail: "Conflict." }, 409);
      Object.assign(item, body); item.revision += 1;
    }
    return json(res, item);
  }
  if (pathname === "/api/v1/admin/social-links" && req.method === "GET") return json(res, { ...page(state.socialLinks), results: state.socialLinks });
  if (pathname === "/api/v1/admin/social-links" && req.method === "POST") {
    const body = await readBody(req);
    const item = { ...body, id: state.socialLinks.length + 1, revision: 1 };
    state.socialLinks.push(item);
    return json(res, item, 201);
  }
  if (pathname === "/api/v1/admin/writing/categories") {
    return req.method === "POST" ? json(res, { ...state.categories[0], id: state.categories.length + 1 }, 201) : json(res, page(state.categories));
  }
  if (pathname === "/api/v1/admin/writing/tags") {
    return req.method === "POST" ? json(res, { ...state.tags[0], id: state.tags.length + 1 }, 201) : json(res, page(state.tags));
  }
  if (pathname === "/api/v1/admin/writing/articles" && req.method === "POST") {
    const body = await readBody(req);
    const item = {
      id: state.nextArticleId++, profile: 1, title: body.title ?? "Untitled", subtitle: body.subtitle ?? "",
      excerpt: body.excerpt ?? "", slug: body.slug ?? `article-${state.nextArticleId}`, category: Number(body.category ?? 1),
      tags: body.tags ?? [], author: 1, attached_cover_asset_id: body.attached_cover_asset_id ?? null,
      body: body.body ?? { type: "doc", content: [] }, body_schema_version: 1,
      plain_text: body.plain_text ?? (body.body ? docText(body.body) : "Fixture body."),
      safe_html: body.safe_html ?? `<p>${escapeHtml(body.plain_text ?? (body.body ? docText(body.body) : "Fixture body."))}</p>`,
      reading_time: 1, headings: [], meta_title: body.meta_title ?? "", meta_description: body.meta_description ?? "",
      canonical_url: body.canonical_url ?? "", noindex: false, featured: false, featured_order: 0,
      private_note: body.private_note ?? "PRIVATE FIXTURE NOTE", status: "draft",
      publish_at: null, revision: 1, updated_at: "2026-01-01T00:00:00Z", references: [],
    };
    state.articles.push(item);
    return json(res, item, 201);
  }
  if (pathname === "/api/v1/admin/writing/articles") {
    const status = url.searchParams.get("status") ?? "";
    const items = status ? state.articles.filter((item) => item.status === status) : state.articles;
    return json(res, page(items));
  }
  const adminArticle = pathname.match(/^\/api\/v1\/admin\/writing\/articles\/(\d+)$/);
  if (adminArticle) {
    const item = state.articles.find((entry) => entry.id === Number(adminArticle[1]));
    if (!item) return json(res, { detail: "Not found." }, 404);
    if (req.method === "PATCH") {
      const body = await readBody(req);
      if (body.expected_revision && body.expected_revision !== item.revision) return json(res, { detail: "Conflict." }, 409);
      Object.assign(item, body, { revision: item.revision + 1 });
      if (body.body) {
        item.plain_text = docText(item.body);
        item.safe_html = `<p>${escapeHtml(item.plain_text)}</p>`;
      }
    }
    if (req.method === "DELETE") return deleteRecord(req, res, state.articles, item);
    return json(res, item);
  }
  const workflow = pathname.match(/^\/api\/v1\/admin\/writing\/articles\/(\d+)\/(autosave|draft|publish|preview|restore|revisions)$/);
  if (workflow) {
    const item = state.articles.find((entry) => entry.id === Number(workflow[1]));
    if (!item) return json(res, { detail: "Not found." }, 404);
    const action = workflow[2];
    if (action === "revisions") return json(res, { results: [{ id: 1, revision: 1, event: "created", created_at: "2020-01-01T00:00:00Z", title: item.title, slug: item.slug, actor: "Fixture editor" }] });
    if (action === "preview") {
      const source = req.method === "POST" ? await readBody(req) : item;
      return json(res, { ...publicArticle(item), ...source, title: source.title ?? item.title, status: source.status ?? item.status }, 200,
        { "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer" });
    }
    const body = await readBody(req);
    if (body.expected_revision && body.expected_revision !== item.revision) return json(res, { detail: "Conflict." }, 409);
    if (action === "publish") Object.assign(item, body, published);
    if (action === "draft") Object.assign(item, body, { status: "draft", publish_at: null });
    item.revision += 1;
    return json(res, item);
  }

  if (pathname === "/api/v1/admin/media" && req.method === "POST") {
    // The multipart body carries each file's own alt text (phase 6b: one alt per photo).
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString("utf8");
    const altMatch = raw.match(/name="alt"\r\n\r\n([^\r\n]*)/);
    const asset = { ...image("c"), id: state.nextMediaId++, public_id: `c${String(state.nextMediaId).padStart(31, "0")}`,
      alt: altMatch ? altMatch[1] : "Uploaded fixture image", revision: 1, visibility: "public", upload_status: "ready", resource_type: "image",
      mime_type: "image/png", size: 512, usage_count: 0, created_at: "2026-01-01T00:00:00Z" };
    state.media.push(asset);
    return json(res, asset, 201);
  }
  if (pathname === "/api/v1/admin/media") return json(res, page(state.media));
  const mediaVisibility = pathname.match(/^\/api\/v1\/admin\/media\/(\d+)\/visibility$/);
  if (mediaVisibility && req.method === "POST") {
    const item = state.media.find((entry) => entry.id === Number(mediaVisibility[1]));
    if (!item) return json(res, { detail: "Not found." }, 404);
    const body = await readBody(req);
    if (body.expected_revision !== undefined && body.expected_revision !== item.revision) return json(res, { detail: "Conflict." }, 409);
    if (!["public", "private"].includes(body.visibility)) return json(res, { detail: "Invalid visibility." }, 400);
    item.visibility = body.visibility; item.revision = (item.revision ?? 1) + 1;
    return json(res, item);
  }
  const mediaDetail = pathname.match(/^\/api\/v1\/admin\/media\/(\d+)$/);
  if (mediaDetail) {
    const item = state.media.find((entry) => entry.id === Number(mediaDetail[1]));
    if (!item) return json(res, { detail: "Not found." }, 404);
    if (req.method === "PATCH") {
      // As in the backend: alt text is required and the revision must match.
      const body = await readBody(req);
      if (body.expected_revision !== (item.revision ?? 1)) return json(res, { detail: "Conflict." }, 409);
      if (typeof body.alt !== "string" || !body.alt.trim()) return json(res, { detail: "Invalid." }, 400);
      Object.assign(item, { alt: body.alt, caption: body.caption ?? "", credit: body.credit ?? "", revision: (item.revision ?? 1) + 1 });
    }
    return json(res, item);
  }
  if (pathname === "/api/v1/admin/gallery/entries" && req.method === "POST") {
    const body = await readBody(req);
    const item = { id: state.nextEntryId++, profile: 1, asset: Number(body.asset ?? body.asset_id ?? 1),
      title: body.title ?? "Untitled entry", slug: body.slug ?? `entry-${state.nextEntryId}`,
      alt: body.alt ?? "Fixture image", caption: body.caption ?? "", story: body.story ?? "",
      location: body.location ?? "", credit: body.credit ?? "",
      album: null, date_precision: "", date_year: null, date_month: null,
      date_day: null, featured: false, position: 0, status: "draft", publish_at: null, revision: 1 };
    state.galleryEntries.push(item);
    return json(res, item, 201);
  }
  if (pathname === "/api/v1/admin/gallery/entries") return json(res, page(state.galleryEntries));
  const entryDetail = pathname.match(/^\/api\/v1\/admin\/gallery\/entries\/(\d+)$/);
  if (entryDetail) {
    const item = state.galleryEntries.find((entry) => entry.id === Number(entryDetail[1]));
    if (!item) return json(res, { detail: "Not found." }, 404);
    if (req.method === "PATCH") Object.assign(item, await readBody(req), { revision: item.revision + 1 });
    if (req.method === "DELETE") return deleteRecord(req, res, state.galleryEntries, item);
    return json(res, item);
  }
  if (pathname === "/api/v1/admin/gallery/batch/publish") {
    const body = await readBody(req);
    const ids = (body.ids ?? (Array.isArray(body.items) ? body.items.map((entry) => entry.id) : [])).map(Number);
    for (const item of state.galleryEntries) if (ids.includes(item.id)) Object.assign(item, published, { revision: item.revision + 1 });
    return json(res, { updated: ids.length });
  }
  if (pathname === "/api/v1/admin/gallery/albums") {
    return req.method === "POST" ? json(res, { id: 2, slug: "fixture-taxonomy", name: "Fixture taxonomy" }, 201) : json(res, page([]));
  }

  if (pathname === "/api/v1/admin/portfolio/projects" && req.method === "POST") {
    const body = await readBody(req);
    const item = {
      id: state.nextProjectId++, profile: 1, title: body.title ?? "Untitled project", slug: body.slug ?? `project-${state.nextProjectId}`,
      categories: body.categories ?? [2], summary: body.summary ?? "Fixture summary.", role: body.role ?? "Engineer",
      start_precision: "year", start_year: 2024, start_month: null, start_day: null, end_precision: "",
      end_year: null, end_month: null, end_day: null, is_ongoing: false, featured: false, featured_order: 0,
      technologies: body.technologies ?? [1], cover: null, problem: body.problem ?? "", solution: body.solution ?? "",
      architecture: body.architecture ?? "", outcomes: body.outcomes ?? "", lessons: body.lessons ?? "",
      sections: body.sections ?? [], metrics: body.metrics ?? [], links: body.links ?? [],
      project_media: body.project_media ?? [], private_note: "PRIVATE FIXTURE NOTE",
      status: body.status ?? "published", publish_at: published.publish_at, revision: 1,
    };
    state.projects.push(item);
    return json(res, item, 201);
  }
  if (pathname === "/api/v1/admin/portfolio/projects") {
    // Like the backend: the list needs a valid profile id.
    if (!/^\d{1,10}$/.test(url.searchParams.get("profile") ?? "")) return json(res, ["A valid profile is required."], 400);
    return json(res, page(state.projects));
  }
  const projectDetailRoute = pathname.match(/^\/api\/v1\/admin\/portfolio\/projects\/(\d+)$/);
  if (projectDetailRoute) {
    const item = state.projects.find((entry) => entry.id === Number(projectDetailRoute[1]));
    if (!item) return json(res, { detail: "Not found." }, 404);
    if (req.method === "PATCH") {
      const body = await readBody(req);
      if (body.expected_revision && body.expected_revision !== item.revision) return json(res, { detail: "Conflict." }, 409);
      Object.assign(item, body, { revision: item.revision + 1 });
    }
    if (req.method === "DELETE") return deleteRecord(req, res, state.projects, item);
    return json(res, item);
  }
  const projectPreview = pathname.match(/^\/api\/v1\/admin\/portfolio\/projects\/(\d+)\/preview$/);
  if (projectPreview) {
    const item = state.projects.find((entry) => entry.id === Number(projectPreview[1]));
    return item ? json(res, projectDetail(item), 200, { "X-Robots-Tag": "noindex, nofollow" }) : json(res, { detail: "Not found." }, 404);
  }

  if (pathname.startsWith("/api/v1/admin/")) {
    if (req.method === "GET") return json(res, page([]));
    return json(res, { ok: true });
  }
  return json(res, { detail: "Not found." }, 404);
});

backend.listen(port, "127.0.0.1", () => {
  console.log(`Phase 29 fixture backend listening on http://127.0.0.1:${port}`);
});
