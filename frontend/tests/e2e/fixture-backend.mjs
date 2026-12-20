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

// Phase R1: theme fixtures. Token sets copied from backend/core/theme.py build() for these two presets.
const THEME_TOKENS = {
  original: {"light": {"primary": "#14213D", "on_primary": "#FAFAF7", "heading": "#14213D", "accent": "#167D4B", "accent_hover": "#11663D", "on_accent": "#FAFAF7", "link": "#167D4B", "highlight": "#E5B45A", "on_highlight": "#14213D", "bg": "#FAFAF7", "surface": "#FFFFFF", "surface_muted": "#F3F2EC", "text": "#252A32", "muted": "#5B616B", "line": "#E3E1D9", "border": "#687585", "focus": "#167D4B", "danger": "#A12D2D", "success": "#11663D", "warning": "#8A5D10"}, "dark": {"primary": "#0A101E", "on_primary": "#FAFAF7", "heading": "#FAFAF7", "accent": "#4CC38A", "accent_hover": "#6AD3A0", "on_accent": "#0B1220", "link": "#4CC38A", "highlight": "#E5B45A", "on_highlight": "#0A101E", "bg": "#0E1628", "surface": "#16213A", "surface_muted": "#1C2944", "text": "#E6E8EC", "muted": "#A9B0BC", "line": "#263453", "border": "#7D8AA0", "focus": "#4CC38A", "danger": "#F28B82", "success": "#4CC38A", "warning": "#E5B45A"}},
  ocean: {"light": {"primary": "#0B3954", "on_primary": "#F7FAFC", "heading": "#0B3954", "accent": "#0A6E7C", "accent_hover": "#07515B", "on_accent": "#F7FAFC", "link": "#0A6E7C", "highlight": "#FFB86B", "on_highlight": "#0B3954", "bg": "#F7FAFC", "surface": "#FFFFFF", "surface_muted": "#EEF2F4", "text": "#1E2A33", "muted": "#5F686F", "line": "#DDE1E4", "border": "#80888D", "focus": "#0A6E7C", "danger": "#B42318", "success": "#1F7A45", "warning": "#8A5D10"}, "dark": {"primary": "#09141B", "on_primary": "#FBFCFE", "heading": "#FBFCFE", "accent": "#0A9EB8", "accent_hover": "#0CBBDA", "on_accent": "#0D1D26", "link": "#0A9EB8", "highlight": "#FFB86B", "on_highlight": "#09141B", "bg": "#0D1D26", "surface": "#152B37", "surface_muted": "#1F3440", "text": "#E6E8EC", "muted": "#A1A7AD", "line": "#303D46", "border": "#7A8289", "focus": "#0A9EB8", "danger": "#F28B82", "success": "#5BC98F", "warning": "#E8B65C"}},
};
const THEME_PRESETS = [
  { key: "original", name: "Original", description: "The site as launched.", values: { preset: "original", primary: "#14213D", accent: "#167D4B", highlight: "#E5B45A", background: "#FAFAF7", surface: "#FFFFFF", text: "#252A32", heading_font: "montserrat", body_font: "inter", reading_font: "playfair" } },
  { key: "ocean", name: "Ocean", description: "Deep blue and teal.", values: { preset: "ocean", primary: "#0B3954", accent: "#0A6E7C", highlight: "#FFB86B", background: "#F7FAFC", surface: "#FFFFFF", text: "#1E2A33", heading_font: "sora", body_font: "inter", reading_font: "lora" } },
];
const FIXTURE_PLATFORMS = [
  { key: "linkedin", name: "LinkedIn", group: "Professional", hosts: ["linkedin.com"], handle_template: "https://www.linkedin.com/in/{handle}/" },
  { key: "github", name: "GitHub", group: "Code", hosts: ["github.com"], handle_template: "https://github.com/{handle}" },
  { key: "x", name: "X (Twitter)", group: "Social", hosts: ["x.com", "twitter.com"], handle_template: "https://x.com/{handle}" },
  { key: "website", name: "Website", group: "Other", hosts: [], handle_template: null },
];
function themeTokensFor(values) {
  const base = THEME_TOKENS[values.preset] ?? THEME_TOKENS.original;
  return values.preset in THEME_TOKENS ? base : { light: { ...base.light, accent: values.accent, link: values.accent, focus: values.accent }, dark: base.dark };
}
function themeReport() {
  const row = (pair) => ({ pair, label: pair, ratio: 7, minimum: 4.5, ok: true });
  return { light: ["text/bg", "link/bg"].map(row), dark: ["text/bg", "link/bg"].map(row) };
}
function studioTheme() {
  const tokens = themeTokensFor(state.theme.values);
  return { profile: 1, revision: state.theme.revision, values: state.theme.values, tokens, report: themeReport(), adjusted: { light_link: false },
    presets: THEME_PRESETS, fonts: [], dark_override_keys: ["background", "surface", "text", "accent"], versions: state.theme.versions, updated_at: null };
}
function publicSocial(link) {
  const placements = [["footer", "show_in_footer"], ["contact", "show_on_contact"], ["hero", "show_in_hero"], ["header", "show_in_header"]]
    .filter(([, field]) => link[field]).map(([name]) => name);
  return { slug: link.slug, platform: link.platform ?? "website", label: link.label || link.platform || "Link", url: link.url, position: link.position ?? 0, placements, primary: Boolean(link.is_primary) };
}

// Phase R4: header, footer and menu. A small copy of backend/core/chrome.py (defaults, resolution, link check).
const CHROME_PAGES = { about: ["About", "/about"], work: ["Work", "/work"], services: ["Services", "/services"], insights: ["Insights", "/insights"],
  gallery: ["Gallery", "/gallery"], experience: ["Experience", "/experience"], initiatives: ["Initiatives", "/initiatives"], contact: ["Contact", "/contact"],
  now: ["Now", "/now"], uses: ["Uses", "/uses"], press: ["Press kit", "/press"], speaking: ["Speaking", "/speaking"], library: ["Library", "/library"] };
const CHROME_DEFAULT_NAV = [["about", "header"], ["work", "header"], ["services", "header"], ["insights", "header"], ["gallery", "header"],
  ["contact", "header"], ["experience", "footer"], ["initiatives", "footer"], ["now", "footer"], ["uses", "footer"], ["press", "footer"],
  ["speaking", "footer"], ["library", "footer"]]
  .map(([key, location]) => ({ key, location, label: "" }));
const CHROME_DEFAULTS = { header_cta_enabled: false, header_cta_label: "Let's talk", header_cta_href: "/contact", availability_status: "hidden",
  availability_text: "", footer_tagline: "", footer_cta_enabled: false, footer_cta_title: "Let's build something meaningful together.",
  footer_cta_label: "Start a conversation", footer_cta_href: "/contact", footer_note: "", show_local_time: false, time_zone: "Africa/Lagos", show_back_to_top: true };
const AVAILABILITY_TEXT = { available: "Available for new projects", limited: "Limited availability", booked: "Fully booked", not_looking: "Not taking new work" };
function chromeLinkOk(href) {
  return typeof href === "string" && (/^\/(?!\/)/.test(href) || /^https?:\/\/[^@\s]+$/.test(href) || /^mailto:|^tel:/.test(href));
}
function publicChrome(published, headline) {
  const values = state.chrome.values;
  const header = [], more = [], footerLinks = [];
  // Like complete_navigation in the backend: built-in pages the saved list does not mention keep their launch place.
  const listed = new Set(values.navigation.map((item) => item.key));
  for (const item of [...values.navigation, ...CHROME_DEFAULT_NAV.filter((entry) => !listed.has(entry.key))]) {
    if (item.location === "hidden") continue;
    let link;
    if (item.key === "custom") {
      if (!chromeLinkOk(item.url)) continue;
      link = { key: "custom", label: item.label, href: item.url, external: !item.url.startsWith("/"), new_tab: Boolean(item.new_tab) };
    } else if (CHROME_PAGES[item.key] && published.includes(item.key)) {
      link = { key: item.key, label: item.label || CHROME_PAGES[item.key][0], href: CHROME_PAGES[item.key][1], external: false, new_tab: false };
    } else continue;
    if (item.location === "header") header.push(link); else if (item.location === "more") more.push(link);
    footerLinks.push(link);
  }
  const button = (enabled, label, href) => enabled && chromeLinkOk(href) && label ? { label, href, external: !href.startsWith("/") } : null;
  const footerCta = button(values.footer_cta_enabled, values.footer_cta_label, values.footer_cta_href);
  return { header, more, footer_links: footerLinks,
    cta: button(values.header_cta_enabled, values.header_cta_label, values.header_cta_href),
    availability: values.availability_status === "hidden" ? null : { status: values.availability_status, text: values.availability_text || AVAILABILITY_TEXT[values.availability_status] },
    footer: { tagline: values.footer_tagline || headline, cta: footerCta && { ...footerCta, title: values.footer_cta_title }, note: values.footer_note,
      time_zone: values.show_local_time ? values.time_zone : null, back_to_top: values.show_back_to_top } };
}

// Phase R5: the home page builder. A small copy of backend/core/home_layout.py (titles, counts, launch defaults).
const HOME_KINDS = {
  highlights: ["Highlights", null, [], true], pillars: ["What guides the work", null, [], true],
  featured_work: ["Selected work", [1, 6, 3], ["featured", "latest"], true], journey: ["The journey so far", [1, 8, 3], [], true],
  insights: ["Latest insights", [1, 6, 3], ["featured", "latest"], true], initiatives: ["Teaching and initiatives", [1, 6, 3], [], true],
  services: ["How I can help", [1, 6, 3], [], false], skills: ["Skills and tools", [1, 16, 8], [], false],
  certifications: ["Certifications", [1, 12, 6], [], false], gallery: ["From the gallery", [2, 12, 6], ["featured", "latest"], false],
  testimonials: ["What people say", [1, 6, 3], [], false],
  stats: ["In numbers", [2, 8, 4], [], false],
  closing: ["", null, [], true],
};
const HOME_NAMES = { highlights: "Highlights strip", pillars: "Pillars", featured_work: "Case studies", journey: "Journey", insights: "Articles",
  initiatives: "Initiatives and teaching", services: "Services", skills: "Skills", certifications: "Certifications", gallery: "Gallery",
  testimonials: "Testimonials", stats: "Stats band", closing: "Closing invitation" };
function homeDefaultSections() {
  return Object.entries(HOME_KINDS).map(([kind, [, limit, sources, enabled]]) => ({ kind, enabled, title: "", intro: "",
    ...(limit ? { limit: limit[2] } : {}), ...(sources.length ? { source: sources[0] } : {}) }));
}
function homePublicLayout() {
  return state.homeLayout.sections.filter((item) => item.enabled).map((item) => ({ kind: item.kind, title: item.title || HOME_KINDS[item.kind][0],
    intro: item.intro || "", ...(item.limit ? { limit: item.limit } : {}), ...(item.source ? { source: item.source } : {}) }));
}
function homeStudio() {
  return { profile: 1, revision: state.homeLayout.revision, sections: state.homeLayout.sections, closing_invitation: "",
    kinds: Object.entries(HOME_KINDS).map(([kind, [title, limit, sources]]) => ({ kind, name: HOME_NAMES[kind], default_title: title, limit, sources, has_content: true })),
    presets: [{ key: "original", name: "Original", description: "The home page as launched.", sections: homeDefaultSections() }],
    counts: { featured_projects: 1, featured_articles: 1, featured_photos: 0 } };
}

// Phase R6: site text overrides and the Now / Uses / Press kit pages.
const FIXTURE_COPY_KEYS = ["home.hero.primary_label", "home.hero.primary_href", "work.title", "work.eyebrow", "contact.title", "footer.explore"];
const FIXTURE_COPY_DEFAULTS = { "home.hero.primary_label": "Explore my work", "home.hero.primary_href": "/work", "work.title": "Selected case studies",
  "work.eyebrow": "Engineering portfolio", "contact.title": "Contact", "footer.explore": "Explore" };
function siteTextStudio() {
  return { profile: 1, revision: state.siteText.revision, values: state.siteText.values, groups: ["Home page", "Work", "Contact", "Footer"],
    keys: FIXTURE_COPY_KEYS.map((key) => ({ key, group: key.startsWith("home") ? "Home page" : key.startsWith("work") ? "Work" : key.startsWith("contact") ? "Contact" : "Footer",
      label: key, default: FIXTURE_COPY_DEFAULTS[key], max_length: key.endsWith("_href") ? 300 : 80, kind: key.endsWith("_href") ? "link" : "text" })) };
}
const PAGE_TITLES = { now: "Now", uses: "Uses", press: "Press kit" };
function sitePagesStudio() {
  return { profile: 1, paths: { now: "/now", uses: "/uses", press: "/press" },
    pages: Object.keys(PAGE_TITLES).map((kind) => state.sitePages[kind] ?? { kind, enabled: false, title: PAGE_TITLES[kind], intro: "",
      body: { type: "doc", content: [] }, meta_description: "", revision: 0, updated_at: null }) };
}
function publishedNavigation() {
  return ["about", "work", "insights", "gallery", "experience", "initiatives", "services", "contact",
    ...Object.keys(PAGE_TITLES).filter((kind) => state.sitePages[kind]?.enabled),
    ...(state.features.values.speaking_page ? ["speaking"] : []), ...(state.features.values.library ? ["library"] : [])];
}

// Phase R10: feature switches, testimonials, service prices and the /links page (as backend/core/features_views.py).
const FEATURE_LIST = [
  { key: "testimonials", name: "Testimonials", description: "Quotes from clients, colleagues and students." },
  { key: "service_pricing", name: "Service prices", description: "A starting price or \"Contact for a quote\" on each service." },
  { key: "links_page", name: "Links page", description: "A /links page with big buttons and your social icons." },
  { key: "faq", name: "FAQ", description: "Questions and answers on the Services and Contact pages." },
  { key: "awards", name: "Awards", description: "Awards and honours on the Experience page." },
  { key: "languages", name: "Languages", description: "The languages you speak, on the Experience page." },
  { key: "speaking_page", name: "Speaking page", description: "A /speaking page with your topics and past talks." },
  { key: "library", name: "Library page", description: "A /library page with your books and quotes." },
];
// Phase R10 part 3 (as backend/core/features_views.PublicSpeakingView and PublicLibraryView).
const TALK_FORMATS = { keynote: "Keynote", talk: "Talk", workshop: "Workshop", panel: "Panel", podcast: "Podcast", training: "Training" };
// Phase R10 part 2 (as backend/core/features_views.public_extras).
const PROFICIENCY = { native: "Native", fluent: "Fluent", professional: "Professional working", conversational: "Conversational", basic: "Basic" };
function liveOrdered(name) {
  return state.career[name].filter((item) => isLive(item)).sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
}
function publicExtras() {
  const on = state.features.values;
  return {
    process_steps: liveOrdered("process-steps").map((item) => ({ title: item.title, description: item.description ?? "" })),
    faqs: on.faq ? liveOrdered("faqs").map((item) => ({ question: item.question, answer: item.answer, scope: item.scope ?? "general" })) : [],
    awards: on.awards ? liveOrdered("awards").map((item) => ({ title: item.title, issuer: item.issuer ?? "", year: item.year ?? null,
      description: item.description ?? "", url: item.url ?? "" })) : [],
    languages: on.languages ? liveOrdered("languages").map((item) => ({ name: item.name, proficiency: item.proficiency,
      proficiency_label: PROFICIENCY[item.proficiency] ?? "" })) : [],
  };
}
const EXTRA_REQUIRED = { stats: ["value", "label"], "process-steps": ["title"], faqs: ["question", "answer"], awards: ["title"], languages: ["name"],
  "speaking-topics": ["title"], books: ["title"], quotes: ["text"] };
function featuresStudio() {
  return { profile: 1, revision: state.features.revision, values: state.features.values, features: FEATURE_LIST };
}
function servicePrice(item) {
  if (!state.features.values.service_pricing || !item.price_mode || item.price_mode === "hidden") return null;
  if (item.price_mode === "quote") return { mode: "quote", ngn: null, usd: null, unit: item.price_unit ?? "project", note: item.price_note ?? "" };
  if (!item.price_ngn && !item.price_usd) return null;
  return { mode: "from", ngn: item.price_ngn ?? null, usd: item.price_usd ?? null, unit: item.price_unit ?? "project", note: item.price_note ?? "" };
}
function publicTestimonials(limit = 100) {
  if (!state.features.values.testimonials) return [];
  const slugOf = (list, id) => list.find((entry) => entry.id === id && isLive(entry))?.slug ?? null;
  return state.career.testimonials.filter((item) => isLive(item) && item.permission_confirmed)
    .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || (a.position ?? 0) - (b.position ?? 0) || a.id - b.id)
    .slice(0, limit).map((item) => ({ slug: item.slug, quote: item.quote, author_name: item.author_name, author_role: item.author_role ?? "",
      author_company: item.author_company ?? "", author_url: item.author_url ?? "", photo: null, relationship: item.relationship ?? "client",
      project: slugOf(state.projects.map((project) => ({ ...project, status: "published", publish_at: null })), item.project),
      service: slugOf(state.career.services, item.service), year: item.year ?? null, featured: Boolean(item.featured) }));
}
function validationError(res, fields) {
  return json(res, { code: "validation", message: "Please correct the highlighted fields.", fields,
    error: { code: "validation", message: "Please correct the highlighted fields.", fields } }, 400);
}

const state = {
  submissions: [], searches: [],
  // Like migration 0041: the six original enquiry types. The Studio adds more.
  enquiryTypes: [["collaboration", "Collaboration"], ["job", "Job"], ["mobile_app", "Mobile app"], ["teaching_speaking", "Teaching or speaking"],
    ["web_project", "Web project"], ["other", "Other"]].map(([value, label]) => ({ value, label })),
  resumeEnabled: true,
  socialLinks: [],
  siteText: { revision: 0, values: {} },
  features: { revision: 0, values: { testimonials: false, service_pricing: false, links_page: false, faq: false, awards: false, languages: false,
    speaking_page: false, library: false } },
  sitePages: {},
  homeLayout: { revision: 0, sections: homeDefaultSections() },
  chrome: { revision: 0, values: { navigation: CHROME_DEFAULT_NAV, ...CHROME_DEFAULTS } },
  theme: { revision: 0, versions: [], values: { ...THEME_PRESETS[0].values, dark_overrides: {}, allow_dark_mode: true } },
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
    programmes: [], teaching: [], speaking: [], media: [], testimonials: [], links: [],
    stats: [], "process-steps": [], faqs: [], awards: [], languages: [], "speaking-topics": [], books: [], quotes: [],
    services: [{ id: 1, revision: 1, profile: 1, slug: "fixture-service", name: "Fixture service", contribution: "Fixture service summary.",
      category: "Web", public_url: "", enquiry_url: "", available: true, position: 0, deliverables: "Fixture design\nFixture build",
      skills: [1, 2], related_projects: [1], enquiry_type: "mobile_app", status: "published", publish_at: "2020-01-01T00:00:00Z" }] },
  nextArticleId: 10, nextProjectId: 10, nextEntryId: 10, nextMediaId: 10,
  categories: [{ id: 1, slug: "essays", name: "Essays", description: "Fixture category", position: 0 }],
  tags: [{ id: 1, slug: "fixture", name: "Fixture", description: "", position: 0 }],
  albums: [{ id: 1, slug: "fixture-album", name: "Fixture album", description: "Fixture album description.", position: 0, status: "published", publish_at: "2020-01-01T00:00:00Z", revision: 1 }],
  // Phase R11 part 3: the first-run setup wizard. Closed (the fixture site has an owner) unless a spec opens it.
  setup: { state: "closed", completed: null },
  // Phase R11 part 2: other profiles, seen only by Settings › Site (the Studio's profile list stays the fixture one).
  otherProfiles: [{ id: 2, slug: "debug-1", display_name: "Debug profile", status: "published", revision: 1, is_primary: false, live: true,
    updated_at: "2020-01-01T00:00:00Z", counts: { jobs: 0, credentials: 0, case_studies: 0, articles: 3, photos: 0, profile_sections: 1 }, total: 4 }],
  delivery: { notification_email: "", environment_receiver: "o•••@example.com", receiver_source: "environment", sending_configured: true, sender: "site@example.com", has_settings: true },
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
    // Phase R7: two screenshots for the case-study carousel and lightbox.
    project_media: [{ ...image("d"), alt: "Fixture screenshot one", caption: "First screen" }, { ...image("e"), alt: "Fixture screenshot two", caption: "Second screen" }],
    private_note: "PRIVATE FIXTURE NOTE", ...published, revision: 1,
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

/** A to Z by label, with "Other" last (as the backend sends them). */
function orderedEnquiryTypes() {
  return [...state.enquiryTypes].sort((a, b) => (a.value === "other" ? 1 : b.value === "other" ? -1 : a.label.localeCompare(b.label)));
}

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
  if (req.fixtureBody) return req.fixtureBody; // already read by a validation step (phase R10)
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

  // Phase R11 part 3: setup wizard. `/__fixture/setup` opens it; the token below is synthetic.
  if (pathname === "/__fixture/setup" && req.method === "POST") {
    const body = await readBody(req);
    if (!["open", "closed", "unconfigured"].includes(body.state)) return json(res, { detail: "Invalid state." }, 400);
    state.setup.state = body.state;
    return json(res, { state: state.setup.state });
  }
  if (pathname === "/api/v1/admin/setup/status") return json(res, { state: state.setup.state });
  if (pathname === "/api/v1/admin/setup/check" || pathname === "/api/v1/admin/setup/complete") {
    const body = await readBody(req);
    if (state.setup.state === "closed") return json(res, { error: "Setup is closed. Sign in instead.", state: "closed" }, 403);
    if (state.setup.state === "unconfigured") return json(res, { error: "Setup is not switched on. Set SETUP_TOKEN on the backend first.", state: "unconfigured" }, 403);
    if (body.token !== "fixture-setup-token-0123456789abcdefghij") return json(res, { error: "That setup token is not right. Copy it again from your backend settings." }, 403);
    if (pathname.endsWith("/check")) return json(res, {
      checks: [
        { key: "database", label: "Database", ok: true, required: true, detail: "Connected." },
        { key: "sign_in", label: "Sign-in keys", ok: true, required: true, detail: "JWT_SIGNING_KEY and INTERNAL_AUTH_SECRET are set." },
        { key: "media", label: "Image storage (Cloudinary)", ok: true, required: false, detail: "Ready for uploads." },
        { key: "email", label: "Email (Resend)", ok: false, required: false, detail: "Not set up: messages are still saved in your Studio inbox, but you will not get an email until RESEND_API_KEY and DEFAULT_FROM_EMAIL are set." },
        { key: "site_url", label: "Site address", ok: true, required: false, detail: "Set." },
      ],
      purposes: [["hired", "Get hired"], ["clients", "Win clients"], ["teach", "Teach"], ["write", "Write"], ["speak", "Speak"], ["photography", "Share photography"]].map(([key, name]) => ({ key, name })),
      themes: [
        { key: "original", name: "Original", description: "Navy, green and gold.", colours: { primary: "#14213D", accent: "#167D4B", highlight: "#E5B45A", background: "#FAFAF7", text: "#252A32" } },
        { key: "ocean", name: "Ocean", description: "Deep blue and teal.", colours: { primary: "#0B3954", accent: "#087E8B", highlight: "#F2C14E", background: "#F7FAFC", text: "#1F2933" } },
      ],
      platforms: [{ key: "linkedin", name: "LinkedIn" }, { key: "github", name: "GitHub" }, { key: "website", name: "Website" }],
    });
    const fields = {};
    if (body.password === "password") fields.password = ["This password is too common."];
    for (const [index, link] of (body.social ?? []).entries()) {
      if (link.platform === "github" && !String(link.url).startsWith("https://github.com/")) fields.social = [`Link ${index + 1}: Enter a GitHub address (github.com).`];
    }
    if (Object.keys(fields).length) return json(res, { error: "Please correct the highlighted fields.", fields }, 400);
    const answers = { ...body };
    delete answers.password;
    delete answers.token;
    state.setup = { state: "closed", completed: answers };
    return json(res, { username: body.username, profile: { slug: "fixture", status: body.go_live ? "published" : "draft" } }, 201);
  }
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
      navigation: publishedNavigation(),
      chrome: publicChrome(publishedNavigation(), "Fixture headline"),
      copy: state.siteText.values,
      features: state.features.values,
      social_links: [
        { slug: "fixture-github", platform: "github", label: "GitHub", url: "https://github.com/fixture", position: 0, placements: ["footer", "contact", "hero"], primary: false },
        ...state.socialLinks.filter((link) => link.status === "published").map(publicSocial),
      ],
      enquiry_types: orderedEnquiryTypes(),
    });
  }
  if (pathname === "/api/v1/admin/editorial/enquiry-types") {
    if (req.method === "GET") return json(res, page(orderedEnquiryTypes()));
    if (req.method !== "POST") return json(res, { detail: "Method not allowed." }, 405);
    const label = String((await readBody(req)).label ?? "").split(/\s+/).filter(Boolean).join(" ");
    if (!label) return json(res, { label: ["Enter a name for the enquiry type."] }, 400);
    const same = state.enquiryTypes.find((item) => item.label.toLowerCase() === label.toLowerCase());
    if (same) return json(res, same);
    const item = { value: label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "enquiry", label };
    state.enquiryTypes.push(item);
    return json(res, item, 201);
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
  if (pathname === "/api/v1/admin/site-features") {
    if (req.headers.authorization !== "Bearer fixture-access") return json(res, { detail: "Unauthorized." }, 401);
    if (req.method === "GET") return json(res, featuresStudio());
    const body = await readBody(req);
    if (body.expected_revision !== state.features.revision) return json(res, { detail: "Conflict." }, 409);
    const values = body.values ?? {};
    if (Object.keys(values).some((key) => !(key in state.features.values)) || Object.values(values).some((value) => typeof value !== "boolean")) {
      return validationError(res, { values: ["Send each feature as true or false."] });
    }
    state.features = { revision: state.features.revision + 1, values: { ...state.features.values, ...values } };
    return json(res, featuresStudio());
  }
  const r10Admin = pathname.match(/^\/api\/v1\/admin\/editorial\/(testimonials|links)(?:\/(\d+))?$/);
  if (r10Admin) {
    if (req.method === "POST" || req.method === "PATCH") {
      // The backend's model rules: permission before publishing a testimonial; a safe address for a link.
      const body = await readBody(req);
      req.fixtureBody = body;
      const id = r10Admin[2] ? Number(r10Admin[2]) : null;
      const current = id ? state.career[r10Admin[1]].find((entry) => entry.id === id) ?? {} : {};
      const merged = { ...current, ...body };
      if (r10Admin[1] === "testimonials" && merged.status === "published" && !merged.permission_confirmed) {
        return validationError(res, { permission_confirmed: ["Confirm you have permission to publish this testimonial."] });
      }
      if (r10Admin[1] === "links" && "url" in body && !chromeLinkOk(body.url)) {
        return validationError(res, { url: ["Use a path on this site, an https address, mailto: or tel:."] });
      }
    }
    return careerAdminRoute(req, res, r10Admin[1], r10Admin[2] ? Number(r10Admin[2]) : null);
  }
  if (pathname === "/api/v1/public/testimonials") return json(res, { results: publicTestimonials() });
  if (pathname === "/api/v1/public/extras") return json(res, publicExtras());
  if (pathname === "/api/v1/public/speaking/fixture") {
    if (!state.features.values.speaking_page) return json(res, { detail: "Not found." }, 404);
    return json(res, { name: "Fixture author",
      topics: liveOrdered("speaking-topics").map((item) => ({ title: item.title, summary: item.summary ?? "", audience: item.audience ?? "",
        duration: item.duration ?? "", formats: Object.keys(TALK_FORMATS).filter((key) => (item.formats ?? []).includes(key)).map((key) => ({ key, label: TALK_FORMATS[key] })) })),
      talks: state.career.speaking.filter((item) => isLive(item)).sort((a, b) => String(b.start_date ?? "").localeCompare(String(a.start_date ?? "")))
        .map((item) => ({ title: item.title, slug: item.slug, description: item.description ?? "", date: item.start_date ?? null, location: item.location ?? "",
          url: item.public_url ?? "", image: null, video_id: "" })) });
  }
  if (pathname === "/api/v1/public/library/fixture") {
    if (!state.features.values.library) return json(res, { detail: "Not found." }, 404);
    return json(res, { books: liveOrdered("books").map((item) => ({ title: item.title, author: item.author ?? "", shelf: item.shelf ?? "read",
      note: item.note ?? "", url: item.url ?? "", cover: null })),
      quotes: liveOrdered("quotes").map((item) => ({ text: item.text, author: item.author ?? "", source: item.source ?? "" })) });
  }
  const extraAdmin = pathname.match(/^\/api\/v1\/admin\/editorial\/(stats|process-steps|faqs|awards|languages|speaking-topics|books|quotes)(?:\/(\d+))?$/);
  if (extraAdmin) {
    if (req.method === "POST" || req.method === "PATCH") {
      const body = await readBody(req);
      req.fixtureBody = body;
      const missing = EXTRA_REQUIRED[extraAdmin[1]].filter((key) => key in body || req.method === "POST").filter((key) => !String(body[key] ?? "").trim());
      if (missing.length) return validationError(res, Object.fromEntries(missing.map((key) => [key, ["This field is required."]])));
      // As the backend: topic formats are stored in one stable order (SpeakingTopic.clean), not the order they were ticked.
      if (extraAdmin[1] === "speaking-topics" && Array.isArray(body.formats)) {
        body.formats = Object.keys(TALK_FORMATS).filter((key) => body.formats.includes(key));
      }
    }
    return careerAdminRoute(req, res, extraAdmin[1], extraAdmin[2] ? Number(extraAdmin[2]) : null);
  }
  if (pathname === "/api/v1/public/links/fixture") {
    if (!state.features.values.links_page) return json(res, { detail: "Not found." }, 404);
    const links = state.career.links.filter((item) => isLive(item)).sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id)
      .map((item) => ({ title: item.title, description: item.description ?? "", url: item.url, highlight: Boolean(item.highlight) }));
    return json(res, { name: "Fixture author", headline: "Fixture headline", portrait: null, links });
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
  // Phase R9 part 2: usage counts and the organisation merge, as in backend/core/career_tools_views.py.
  if (pathname === "/api/v1/admin/career/usage" && req.method === "GET") {
    const organizations = {};
    for (const [key, list] of [["experiences", state.career.experiences], ["education", state.career.education ?? []], ["credentials", state.career.credentials]]) {
      for (const item of list) {
        if (typeof item.organization !== "number") continue;
        organizations[item.organization] ??= { experiences: 0, education: 0, credentials: 0 };
        organizations[item.organization][key] += 1;
      }
    }
    const skills = {};
    for (const skill of state.career.skills) {
      const counts = { projects: state.projects.filter((item) => (item.technologies ?? []).includes(skill.id)).length,
        experiences: state.career.experiences.filter((item) => (item.skills ?? []).includes(skill.id)).length,
        credentials: state.career.credentials.filter((item) => (item.skills ?? []).includes(skill.id)).length,
        services: state.career.services.filter((item) => (item.skills ?? []).includes(skill.id)).length };
      if (Object.values(counts).some(Boolean)) skills[skill.id] = counts;
    }
    return json(res, { organizations, skills }, 200, { "Cache-Control": "private, no-store" });
  }
  // Phase R11 part 2: which profile the site shows, and Settings › Site.
  if (pathname === "/api/v1/public/primary-profile") return json(res, { slug: "fixture" });
  if (pathname.startsWith("/api/v1/admin/site")) {
    const counts = { jobs: state.career.experiences.length, credentials: state.career.credentials.length, case_studies: state.projects?.length ?? 0, articles: 0, photos: 0, profile_sections: state.identity.length };
    const main = { ...state.profiles[0], is_primary: true, live: true, updated_at: "2020-01-01T00:00:00Z", counts, total: Object.values(counts).reduce((a, b) => a + b, 0) };
    const site = () => [main, ...state.otherProfiles];
    const headers = { "Cache-Control": "private, no-store" };
    if (pathname === "/api/v1/admin/site" && req.method === "GET") return json(res, { profiles: site(), delivery: state.delivery }, 200, headers);
    if (pathname === "/api/v1/admin/site/delivery" && req.method === "PATCH") {
      const body = await readBody(req);
      const value = String(body.notification_email ?? "").trim();
      if (value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) return json(res, { error: "Enter an email address such as you@example.com, or leave it empty." }, 400, headers);
      state.delivery = { ...state.delivery, notification_email: value, receiver_source: value ? "studio" : "environment" };
      return json(res, { delivery: state.delivery }, 200, headers);
    }
    const target = pathname.match(/^\/api\/v1\/admin\/site\/profiles\/(\d+)(\/primary)?$/);
    if (target) {
      const id = Number(target[1]);
      const body = await readBody(req);
      if (id === 1) return json(res, { error: "This is the primary profile, which your site shows. Make another profile primary first." }, 400, headers);
      const other = state.otherProfiles.find((item) => item.id === id);
      if (!other) return json(res, { detail: "Not found." }, 404, headers);
      if (target[2]) return json(res, { error: "The fixture keeps its primary profile." }, 400, headers);
      if (body.confirm_slug !== other.slug) return json(res, { error: `Type “${other.slug}” to confirm.` }, 400, headers);
      state.otherProfiles = state.otherProfiles.filter((item) => item.id !== id);
      return json(res, { deleted: true, items_removed: other.total, profiles: site() }, 200, headers);
    }
  }
  // Phase R11 part 1: import and export. The real reading is tested in the backend (tests/test_portability.py); here a
  // JSON file gives a fixed preview: a new job, a skill that exists (Django), a credential without a date, a language.
  if (pathname === "/api/v1/admin/import/preview" && req.method === "POST") {
    const { raw = "" } = await readBody(req);
    if (!/filename="[^"]+\.json"/.test(raw)) return json(res, { error: "No LinkedIn files found in this ZIP. It should contain files such as Positions.csv, Education.csv and Skills.csv." }, 400);
    const start = { precision: "month", year: 2021, month: 3, day: null };
    return json(res, { source: "JSON Resume", items: [
      { key: "job-0", kind: "job", title: "Lead engineer", detail: "Acme Ltd · Mar 2021 – now", state: "new", note: "",
        data: { role: "Lead engineer", organization: "Acme Ltd", start, end: null, is_current: true, summary: "", achievements: [], location: "", employment_type: "" } },
      { key: "skill-1", kind: "skill", title: "Django", detail: "Group: Backend", state: "duplicate", note: "Already in your Studio.", data: { name: "Django", group: "Backend" } },
      { key: "credential-2", kind: "credential", title: "Old cert", detail: "Somebody", state: "problem", note: "No issue date: add this credential by hand.", data: { title: "Old cert" } },
      { key: "language-3", kind: "language", title: "Yoruba", detail: "Native", state: "new", note: "", data: { name: "Yoruba", proficiency: "native", stated: "Native" } },
    ] }, 200, { "Cache-Control": "private, no-store" });
  }
  if (pathname === "/api/v1/admin/import/apply" && req.method === "POST") {
    const body = await readBody(req);
    const created = { job: 0, education: 0, skill: 0, credential: 0, award: 0, language: 0 };
    let organizations = 0;
    for (const { kind, data } of body.items ?? []) {
      const base = { id: state.career.nextId++, profile: body.profile, revision: 1, status: "draft", publish_at: null };
      if (kind === "job") {
        let org = state.career.organizations.find((item) => item.name.toLowerCase() === String(data.organization).toLowerCase());
        if (!org && data.organization) {
          org = { id: state.career.nextId++, profile: body.profile, name: data.organization, slug: String(data.organization).toLowerCase().replace(/\W+/g, "-"), revision: 1, status: "published", publish_at: "2020-01-01T00:00:00Z" };
          state.career.organizations.push(org); organizations += 1;
        }
        state.career.experiences.push({ ...base, role: data.role, slug: String(data.role).toLowerCase().replace(/\W+/g, "-"), organization: org?.id ?? null,
          start_precision: data.start?.precision ?? "", start_year: data.start?.year ?? null, start_month: data.start?.month ?? null, start_day: null,
          end_precision: "", end_year: null, end_month: null, end_day: null, is_current: Boolean(data.is_current), summary: "", achievements: [] });
      } else if (kind === "language") {
        state.career.languages.push({ ...base, name: data.name, proficiency: data.proficiency, position: state.career.languages.length });
      } else continue;
      created[kind] += 1;
    }
    return json(res, { created, organizations_created: organizations }, 201, { "Cache-Control": "private, no-store" });
  }
  if (pathname === "/api/v1/admin/export" || pathname === "/api/v1/admin/export/json-resume") {
    const resume = pathname.endsWith("json-resume");
    const body = resume ? { basics: { name: "Fixture Owner" }, work: [] }
      : { format: "personal-site-export", version: 1, includes_messages: url.searchParams.get("messages") === "1", content: { "core.siteprofile": [{ id: 1, slug: "fixture" }] } };
    return json(res, body, 200, { "Cache-Control": "private, no-store", "Content-Disposition": `attachment; filename="fixture-${resume ? "resume" : "site-export-2026-12-19"}.json"` });
  }
  if (pathname === "/api/v1/admin/career/organizations/merge" && req.method === "POST") {
    const body = await readBody(req);
    const find = (id) => state.career.organizations.find((org) => org.id === id);
    const keep = find(body.keep?.id);
    const others = (body.merge ?? []).map((entry) => ({ entry, org: find(entry.id) }));
    if (!keep || !others.length || others.some(({ org }) => !org || org.id === keep.id)) return json(res, { detail: "Invalid merge." }, 400);
    if (keep.revision !== body.keep.revision || others.some(({ entry, org }) => org.revision !== entry.revision)) return json(res, { detail: "Conflict." }, 409);
    const ids = others.map(({ org }) => org.id);
    const moved = { experiences: 0, education: 0, credentials: 0 };
    for (const [key, list] of [["experiences", state.career.experiences], ["education", state.career.education ?? []], ["credentials", state.career.credentials]]) {
      for (const item of list) if (ids.includes(item.organization)) { item.organization = keep.id; item.revision += 1; moved[key] += 1; }
    }
    keep.revision += 1;
    state.career.organizations = state.career.organizations.filter((org) => !ids.includes(org.id));
    return json(res, { kept: { id: keep.id, name: keep.name, revision: keep.revision, status: keep.status }, moved, deleted: ids.length, published: false });
  }
  const careerAdmin = pathname.match(/^\/api\/v1\/admin\/career\/(organizations|experiences|credentials|skill-groups|skills)(?:\/(\d+))?$/);
  if (careerAdmin) return careerAdminRoute(req, res, careerAdmin[1], careerAdmin[2] ? Number(careerAdmin[2]) : null);
  if (pathname === "/api/v1/public/career/fixture") {
    const blank = { start_precision: "", start_year: null, start_month: null, start_day: null, end_precision: "", end_year: null,
      end_month: null, end_day: null, verified_url: null, skills: [], media: null };
    return json(res, { slug: "fixture", display_name: "Fixture author", headline: "Fixture headline", navigation: ["experience", "education", "skills", "certifications", ...(state.settings.show_resume ? ["resume"] : [])],
      experiences: [...careerPublicExtras().experiences,
        // Phase R7: a second, current role at the same organisation (the page groups them) with skills and highlights.
        { slug: "fixture-lead", role: "Fixture lead", organization: "Fixture organisation", employment_type: "Full-time", location: "Remote",
          summary: "Leads the fixture team.", achievements: ["Shipped the fixture platform.", "Mentored two engineers."], is_current: true,
          is_redacted: false, ...blank, skills: [{ slug: "fixture-skill", name: "Fixture skill" }, { slug: "second-skill", name: "Second skill" }],
          start_precision: "year", start_year: 2023 },
        { slug: "fixture-role", role: "Fixture engineer", organization: "Fixture organisation", employment_type: "", location: "",
          summary: "Fixture role summary.", achievements: [], is_current: false, is_redacted: false, ...blank, start_precision: "year", start_year: 2020 },
        { slug: "confidential-role", role: "Confidential role", organization: null, employment_type: "", location: null,
          summary: "", achievements: [], is_current: false, is_redacted: true, ...blank },
      ],
      education: [{ slug: "fixture-degree", degree: "Fixture degree", field_of_study: "Fixture field", organization: "Fixture university",
        location: "", summary: "", achievements: [], is_current: false, start_precision: "", start_year: null, start_month: null,
        start_day: null, end_precision: "", end_year: null, end_month: null, end_day: null, verified_url: "", media: null }],
      skill_groups: [{ slug: "fixture-group", name: "Fixture group", description: "", position: 0, skills: [
        { slug: "fixture-skill", name: "Fixture skill", description: "", position: 0, is_featured: true },
        { slug: "second-skill", name: "Second skill", description: "", position: 1, is_featured: false },
        { slug: "unused-skill", name: "Unused skill", description: "", position: 2, is_featured: false }] }],
      credentials: [...careerPublicExtras().credentials, { slug: "fixture-cert", title: "Fixture certificate", issuer: "Fixture issuer", credential_type: "",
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
      layout: homePublicLayout(),
      services: [{ title: "Fixture service", slug: "fixture-service", description: "Fixture service description.", available: true }],
      skill_groups: [{ name: "Fixture group", skills: ["Fixture skill", "Second skill"] }],
      credentials: [{ title: "Fixture credential", slug: "fixture-credential", issuer: "Fixture issuer", year: 2024, verified: true, image: null }],
      gallery: [],
      testimonials: publicTestimonials(state.homeLayout.sections.find((entry) => entry.kind === "testimonials")?.limit ?? 3),
      stats: liveOrdered("stats").slice(0, state.homeLayout.sections.find((entry) => entry.kind === "stats")?.limit ?? 4)
        .map((item) => ({ value: item.value, suffix: item.suffix ?? "", label: item.label })),
    });
  }
  if (pathname === "/api/v1/admin/home-layout") {
    if (req.headers.authorization !== "Bearer fixture-access") return json(res, { detail: "Unauthorized." }, 401);
    if (req.method === "GET") return json(res, homeStudio());
    const body = await readBody(req);
    if (body.expected_revision !== state.homeLayout.revision) return json(res, { detail: "Conflict." }, 409);
    const bad = (body.sections ?? []).find((item) => !HOME_KINDS[item.kind]);
    if (bad) {
      const fields = { sections: ["Block 1: unknown block."] };
      return json(res, { error: { code: "validation", message: "Please correct the highlighted fields.", fields }, fields }, 400);
    }
    state.homeLayout = { revision: state.homeLayout.revision + 1, sections: body.sections };
    return json(res, homeStudio());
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
      enquiry_type: item.enquiry_type, price: servicePrice(item) })) });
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
    res.writeHead(200, { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="Fixture-author-Resume.pdf"' }); res.end("%PDF-1.4 fixture");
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

  // Phase R8: the dashboard summary (same shape as core/dashboard_views.py).
  if (pathname === "/api/v1/admin/dashboard") {
    const profile = state.profiles[0];
    const count = (rows) => ({ total: (rows ?? []).length, published: (rows ?? []).filter((row) => row.status === "published").length });
    const content = [
      ["projects", "Case studies", "/admin/work", state.projects], ["articles", "Articles", "/admin/insights", state.articles],
      ["experiences", "Roles", "/admin/experience", state.career.experiences], ["skills", "Skills", "/admin/experience?tab=skills", state.career.skills],
      ["credentials", "Certificates", "/admin/experience?tab=credentials", state.career.credentials],
      ["services", "Services", "/admin/services", state.career.services], ["testimonials", "Testimonials", "/admin/testimonials", state.career.testimonials],
      ["initiatives", "Initiatives", "/admin/initiatives", state.career.initiatives], ["gallery", "Photos", "/admin/gallery", state.galleryEntries],
    ].map(([key, label, href, rows]) => ({ key, label, href, ...count(rows) }));
    const published = Object.fromEntries(content.map((item) => [item.key, item.published]));
    const checks = [
      ["headline", "Add a headline", 10, Boolean(profile?.headline), "/admin/profile#basics"],
      ["bio", "Write a short biography", 10, (profile?.bio ?? "").length >= 80, "/admin/profile#basics"],
      ["portrait", "Add a portrait photo", 15, false, "/admin/profile"],
      ["story", "Publish a story chapter", 10, state.identity.some((row) => row.kind === "chapter" && row.status === "published"), "/admin/profile#story"],
      ["experience", "Publish a role in Experience", 10, published.experiences >= 1, "/admin/experience"],
      ["skills", "Publish at least 5 skills", 5, published.skills >= 5, "/admin/experience?tab=skills"],
      ["projects", "Publish 3 case studies", 15, published.projects >= 3, "/admin/work"],
      ["article", "Publish an article", 10, published.articles >= 1, "/admin/insights"],
      ["testimonial", "Publish a testimonial", 5, published.testimonials >= 1, "/admin/testimonials"],
      ["social", "Link 2 social profiles", 5, state.socialLinks.length >= 2, "/admin/profile"],
      ["contact", "Add a contact email", 5, false, "/admin/profile"],
    ].map(([key, label, weight, done, fix_url]) => ({ key, label, weight, done, fix_url }));
    return json(res, {
      profile: profile ? { id: profile.id, display_name: profile.display_name, status: profile.status, revision: profile.revision, live: profile.status === "published" } : null,
      content: profile ? content : [],
      strength: profile ? { score: checks.filter((check) => check.done).reduce((sum, check) => sum + check.weight, 0), checks } : null,
      week: { views: 0, views_previous: 0, messages: state.inbox.length, unread: state.inbox.filter((row) => row.status === "unread").length },
    });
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
    // Dates default to none, but a milestone keeps the date it was created with (as in the backend).
    const item = { date_precision: "", year: null, month: null, day: null, ...body, id: state.nextIdentityId++, revision: 1, position: state.identity.length,
      is_private: body.is_private !== false, status: body.status ?? "draft" };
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
  if (pathname === "/api/v1/admin/social-links" && req.method === "GET") return json(res, { ...page(state.socialLinks), results: state.socialLinks, platforms: FIXTURE_PLATFORMS });
  if (pathname === "/api/v1/admin/social-links" && req.method === "POST") {
    const body = await readBody(req);
    // Like the backend (phase R2): a handle builds the URL from the platform template; the URL must be on the platform's hosts.
    const platform = FIXTURE_PLATFORMS.find((item) => item.key === (body.platform ?? "website"));
    if (!platform) return json(res, { error: { code: "validation", message: "Please correct the highlighted fields.", fields: { platform: ["Choose a listed platform."] } }, fields: { platform: ["Choose a listed platform."] } }, 400);
    let url = String(body.url ?? "");
    if (!url && body.handle) {
      if (!platform.handle_template) return json(res, { error: { code: "validation", message: "Please correct the highlighted fields.", fields: { handle: ["This platform needs the full profile address (https://…)."] } }, fields: { handle: ["This platform needs the full profile address (https://…)."] } }, 400);
      url = platform.handle_template.replace("{handle}", String(body.handle).replace(/^@/, ""));
    }
    let host = "";
    try { host = new URL(url).hostname; } catch { /* invalid */ }
    if (!host || (platform.hosts.length && !platform.hosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`)))) {
      const fields = { url: [`This is not a ${platform.name} address.`] };
      return json(res, { error: { code: "validation", message: "Please correct the highlighted fields.", fields }, fields }, 400);
    }
    const item = { show_in_footer: true, show_on_contact: true, show_in_hero: false, show_in_header: false, is_primary: false, label: "", handle: "",
      ...body, url, platform: platform.key, id: state.socialLinks.length + 1, revision: 1 };
    state.socialLinks.push(item);
    return json(res, item, 201);
  }
  const socialDetail = pathname.match(/^\/api\/v1\/admin\/social-links\/(\d+)$/);
  if (socialDetail) {
    const item = state.socialLinks.find((link) => link.id === Number(socialDetail[1]));
    if (!item) return json(res, { detail: "Not found." }, 404);
    const body = await readBody(req);
    if (body.expected_revision !== item.revision) return json(res, { detail: "Conflict." }, 409);
    if (req.method === "DELETE") { state.socialLinks.splice(state.socialLinks.indexOf(item), 1); res.writeHead(204); return res.end(); }
    const changes = { ...body };
    delete changes.expected_revision; delete changes.handle;
    Object.assign(item, changes); item.revision += 1;
    return json(res, item);
  }
  // Phase R6: Studio > Site > Site text and Pages; public simple pages.
  const publicPage = pathname.match(/^\/api\/v1\/public\/pages\/fixture\/([a-z]+)$/);
  if (publicPage) {
    const page = state.sitePages[publicPage[1]];
    if (!page?.enabled) return json(res, { detail: "Not found." }, 404);
    return json(res, { kind: page.kind, title: page.title, intro: page.intro, meta_description: page.meta_description,
      safe_html: (page.body.content ?? []).map((node) => `<p>${escapeHtml(docText(node))}</p>`).join(""), updated_at: page.updated_at });
  }
  if (pathname === "/api/v1/admin/site-text" && req.method === "GET") return json(res, siteTextStudio());
  if (pathname === "/api/v1/admin/site-text" && req.method === "POST") {
    const body = await readBody(req);
    if (body.expected_revision !== state.siteText.revision) return json(res, { detail: "Conflict." }, 409);
    const values = Object.fromEntries(Object.entries(body.values ?? {}).map(([key, value]) => [key, String(value).trim()]).filter(([, value]) => value));
    const badLink = Object.entries(values).find(([key, value]) => key.endsWith("_href") && !chromeLinkOk(value));
    if (badLink) {
      const fields = { [badLink[0]]: ["Use a path on this site (/…), an https:// address, mailto: or tel:."] };
      return json(res, { error: { code: "validation", message: "Please correct the highlighted fields.", fields }, fields }, 400);
    }
    state.siteText = { revision: state.siteText.revision + 1, values };
    return json(res, siteTextStudio());
  }
  if (pathname === "/api/v1/admin/site-pages" && req.method === "GET") return json(res, sitePagesStudio());
  if (pathname === "/api/v1/admin/site-pages" && req.method === "POST") {
    const body = await readBody(req);
    const current = state.sitePages[body.kind];
    if (!PAGE_TITLES[body.kind]) return json(res, { error: { code: "validation", message: "Invalid.", fields: { kind: ["Choose a page."] } }, fields: { kind: ["Choose a page."] } }, 400);
    if (body.expected_revision !== (current?.revision ?? 0)) return json(res, { detail: "Conflict." }, 409);
    state.sitePages[body.kind] = { kind: body.kind, enabled: Boolean(body.enabled), title: body.title, intro: body.intro ?? "", body: body.body,
      meta_description: body.meta_description ?? "", revision: (current?.revision ?? 0) + 1, updated_at: "2026-12-17T10:00:00Z" };
    return json(res, sitePagesStudio());
  }
  // Phase R4: Studio > Site > Header & footer.
  if (pathname === "/api/v1/admin/site-chrome" && req.method === "GET") {
    return json(res, { profile: 1, revision: state.chrome.revision, values: state.chrome.values,
      pages: Object.entries(CHROME_PAGES).map(([key, [label, path]]) => ({ key, label, path, has_content: true })),
      availability: [{ key: "hidden", text: "" }, ...Object.entries(AVAILABILITY_TEXT).map(([key, text]) => ({ key, text }))],
      time_zones: ["Africa/Lagos", "Europe/London", "UTC"], limits: { header: 7, items: 30 }, headline: "Fixture headline" });
  }
  if (pathname === "/api/v1/admin/site-chrome" && req.method === "POST") {
    const body = await readBody(req);
    if (body.expected_revision !== state.chrome.revision) return json(res, { detail: "Conflict." }, 409);
    const bad = (body.navigation ?? []).find((item) => item.key === "custom" && !chromeLinkOk(item.url));
    if (bad || (body.header_cta_enabled && !chromeLinkOk(body.header_cta_href))) {
      const fields = bad ? { navigation: ["Item: Use a path on this site (/…), an https:// address, mailto: or tel:."] } : { header_cta_href: ["Use a path on this site (/…), an https:// address, mailto: or tel:."] };
      return json(res, { error: { code: "validation", message: "Please correct the highlighted fields.", fields }, fields }, 400);
    }
    const values = { ...body };
    delete values.profile; delete values.expected_revision;
    state.chrome.values = values;
    state.chrome.revision += 1;
    return json(res, { profile: 1, revision: state.chrome.revision, values, pages: Object.entries(CHROME_PAGES).map(([key, [label, path]]) => ({ key, label, path, has_content: true })),
      availability: [{ key: "hidden", text: "" }, ...Object.entries(AVAILABILITY_TEXT).map(([key, text]) => ({ key, text }))],
      time_zones: ["Africa/Lagos", "Europe/London", "UTC"], limits: { header: 7, items: 30 }, headline: "Fixture headline" });
  }
  // Phase R1: the theme (Studio > Appearance) and its public tokens.
  if (pathname === "/api/v1/public/theme/fixture") {
    const values = state.theme.values;
    return json(res, { preset: values.preset, fonts: { heading: values.heading_font, body: values.body_font, reading: values.reading_font },
      allow_dark_mode: values.allow_dark_mode, ...themeTokensFor(values) });
  }
  if (pathname === "/api/v1/admin/theme/preview" && req.method === "POST") {
    const body = await readBody(req);
    return json(res, { tokens: themeTokensFor(body), report: themeReport(), adjusted: { light_link: false }, errors: [] });
  }
  if (pathname === "/api/v1/admin/theme" && req.method === "GET") return json(res, studioTheme());
  if (pathname === "/api/v1/admin/theme" && req.method === "POST") {
    const body = await readBody(req);
    if (body.expected_revision !== state.theme.revision) return json(res, { detail: "Conflict." }, 409);
    const values = { ...body };
    delete values.profile; delete values.expected_revision;
    state.theme.values = values;
    state.theme.revision += 1;
    state.theme.versions.unshift({ id: state.theme.revision, revision: state.theme.revision, created_at: "2026-12-16T12:00:00Z", values });
    return json(res, studioTheme());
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
    // Phase R9: the list returns the fixture's albums (it returned none before), so the upload review can offer them.
    return req.method === "POST" ? json(res, { id: 2, slug: "fixture-taxonomy", name: "Fixture taxonomy" }, 201) : json(res, page(state.albums));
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
