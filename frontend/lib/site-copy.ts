/**
 * Editable public wording (phase R6): the default for every key. The owner's overrides (Studio ▸ Site ▸ Site text)
 * arrive with the site data; an absent key uses the default below. The keys and defaults must match
 * `KEYS` in backend/core/site_text.py (a backend test compares them). Pure module: usable on the server and in tests.
 */
export const COPY_DEFAULTS = {
  "home.hero.primary_label": "Explore my work",
  "home.hero.primary_href": "/work",
  "home.hero.secondary_label": "Read my insights",
  "home.hero.secondary_href": "/insights",
  "home.hero.tertiary_label": "Work with me",
  "home.hero.tertiary_href": "/services",
  "home.work.read_more": "Read the case study",
  "home.journey.read_more": "Read my story",
  "home.closing.primary_label": "Work with me",
  "home.closing.primary_href": "/services",
  "home.closing.secondary_label": "Get in touch",
  "work.eyebrow": "Engineering portfolio",
  "work.title": "Selected case studies",
  "work.intro": "Public work only. Private and confidential material is never rendered here.",
  "work.read_more": "Read the case study",
  "work.testimonials_title": "What people said",
  "insights.eyebrow": "Insights",
  "insights.title": "Essays and notes",
  "services.eyebrow": "Work together",
  "services.title": "Services",
  "services.intro": "Services currently offered. Pick one to start an enquiry.",
  "services.cta": "Discuss your project",
  "services.process_title": "How I work",
  "services.testimonials_title": "What clients say",
  "services.quote_label": "Contact for a quote",
  "services.faq_title": "Frequently asked questions",
  "gallery.title": "Gallery",
  "gallery.intro": "Published photographs and their stories.",
  "initiatives.title": "Initiatives",
  "experience.download": "Download résumé (PDF)",
  "experience.awards_title": "Awards and honours",
  "experience.languages_title": "Languages",
  "experience.print": "Print",
  "experience.copy_link": "Copy link",
  "about.facts_title": "At a glance",
  "about.story_title": "Story",
  "about.timeline_title": "Timeline",
  "about.philosophy_title": "Philosophy",
  "about.pillars_title": "Pillars",
  "about.influences_title": "Influences",
  "about.continue_reading": "Continue reading",
  "about.influences_note": "Influence does not imply endorsement.",
  "contact.title": "Contact",
  "contact.intro": "Send a message using the form below.",
  "contact.form_title": "Send a message",
  "contact.channels_title": "Other ways to connect",
  "contact.faq_title": "Frequently asked questions",
  "speaking.title": "Speaking",
  "speaking.intro": "Talks, workshops and panels: the topics I speak on and where I have spoken.",
  "speaking.topics_title": "Topics",
  "speaking.talks_title": "Past talks",
  "speaking.cta_label": "Invite me to speak",
  "speaking.cta_href": "/contact?type=teaching_speaking",
  "library.title": "Library",
  "library.intro": "Books that shaped my thinking, what I am reading now, and words I return to.",
  "library.quotes_title": "Words I return to",
  "footer.explore": "Explore",
  "footer.resources": "Resources",
  "footer.back_to_top": "Back to top",
};

export type CopyKey = keyof typeof COPY_DEFAULTS;
export type Copy = (key: CopyKey) => string;

const LINK_KEY = /_href$/;
const MAX_LENGTH = 300;

/** Internal path, http(s) without credentials, mailto: or tel: (the same rule as the header and footer links). */
function safeLink(value: string): boolean {
  if (/^\/(?!\/)[^\s<>"]*$/.test(value)) return true;
  if (/^mailto:[^\s@<>"]+@[^\s@<>"]+\.[^\s<>"]+$/.test(value) || /^tel:\+?[0-9 ()-]{5,20}$/.test(value)) return true;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

/** Valid overrides from an untrusted payload: known keys, non-empty text, safe links. */
export function parseCopy(value: unknown): Partial<Record<CopyKey, string>> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const result: Partial<Record<CopyKey, string>> = {};
  for (const [key, text] of Object.entries(value)) {
    if (!Object.hasOwn(COPY_DEFAULTS, key) || typeof text !== "string") continue;
    const clean = text.trim().slice(0, MAX_LENGTH);
    if (!clean || (LINK_KEY.test(key) && !safeLink(clean))) continue;
    result[key as CopyKey] = clean;
  }
  return result;
}

/** `copy("work.title")`: the owner's wording, else the default. */
export function makeCopy(overrides: Partial<Record<CopyKey, string>> = {}): Copy {
  return (key) => overrides[key] ?? COPY_DEFAULTS[key];
}
