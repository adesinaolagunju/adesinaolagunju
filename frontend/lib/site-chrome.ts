/**
 * Header, footer and menu (phase R4). The backend resolves the menu (`backend/core/chrome.py`); this module checks the
 * shape again before anything is rendered, and rebuilds the launch layout when the payload has no `chrome` block
 * (an older cached response). Pure functions: used by the server and by unit tests.
 */

export type NavLink = { key: string; label: string; href: string; external: boolean; new_tab: boolean };
export type ChromeButton = { label: string; href: string; external: boolean };
export type Availability = { status: "available" | "limited" | "booked" | "not_looking"; text: string };
export type SiteChrome = {
  header: NavLink[];
  more: NavLink[];
  footer_links: NavLink[];
  cta: ChromeButton | null;
  availability: Availability | null;
  footer: { tagline: string; cta: (ChromeButton & { title: string }) | null; note: string; time_zone: string | null; back_to_top: boolean };
};

/** Built-in pages and their fixed URLs. Labels can be renamed in the Studio; URLs never change. */
export const PAGE_PATHS: Record<string, { label: string; href: string }> = {
  about: { label: "About", href: "/about" },
  work: { label: "Work", href: "/work" },
  services: { label: "Services", href: "/services" },
  insights: { label: "Insights", href: "/insights" },
  gallery: { label: "Gallery", href: "/gallery" },
  experience: { label: "Experience", href: "/experience" },
  initiatives: { label: "Initiatives", href: "/initiatives" },
  contact: { label: "Contact", href: "/contact" },
  now: { label: "Now", href: "/now" },
  uses: { label: "Uses", href: "/uses" },
  press: { label: "Press kit", href: "/press" },
  // Phase R10 part 3: present only when switched on in Studio ▸ Site ▸ Features.
  speaking: { label: "Speaking", href: "/speaking" },
  library: { label: "Library", href: "/library" },
};
const LAUNCH_HEADER = ["about", "work", "services", "insights", "gallery", "contact"];
const LAUNCH_FOOTER_ONLY = ["experience", "initiatives", "now", "uses", "press", "speaking", "library"];
const AVAILABILITY_STATUSES = ["available", "limited", "booked", "not_looking"] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** An internal path, an http(s) address without credentials, mailto: or tel:. Anything else is dropped. */
export function safeHref(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 300) return null;
  const href = value.trim();
  if (/^\/(?!\/)[^\s<>"]*$/.test(href)) return href;
  if (/^mailto:[^\s@<>"]+@[^\s@<>"]+\.[^\s<>"]+$/.test(href)) return href;
  if (/^tel:\+?[0-9 ()-]{5,20}$/.test(href)) return href;
  try {
    const url = new URL(href);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* not a URL */ }
  return null;
}

function text(value: unknown, limit: number): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function navLink(value: unknown): NavLink | null {
  if (!isRecord(value)) return null;
  const href = safeHref(value.href);
  const label = text(value.label, 40);
  if (!href || !label) return null;
  const key = typeof value.key === "string" && /^[a-z_]{1,20}$/.test(value.key) ? value.key : "custom";
  return { key, label, href, external: !href.startsWith("/"), new_tab: value.new_tab === true };
}

function links(value: unknown, limit: number): NavLink[] {
  return (Array.isArray(value) ? value : []).flatMap((item) => navLink(item) ?? []).slice(0, limit);
}

function button(value: unknown): ChromeButton | null {
  if (!isRecord(value)) return null;
  const href = safeHref(value.href);
  const label = text(value.label, 40);
  return href && label ? { label, href, external: !href.startsWith("/") } : null;
}

/** The launch layout from the list of page keys that have published content. */
export function launchChrome(published: string[], headline: string): SiteChrome {
  const make = (key: string): NavLink => ({ key, ...PAGE_PATHS[key], external: false, new_tab: false });
  const header = LAUNCH_HEADER.filter((key) => published.includes(key)).map(make);
  const footerOnly = LAUNCH_FOOTER_ONLY.filter((key) => published.includes(key)).map(make);
  return { header, more: [], footer_links: [...header, ...footerOnly], cta: null, availability: null,
    footer: { tagline: headline, cta: null, note: "", time_zone: null, back_to_top: true } };
}

/** A validated chrome block, or the launch layout when the payload has none. */
export function parseChrome(value: unknown, published: string[], headline: string): SiteChrome {
  if (!isRecord(value)) return launchChrome(published, headline);
  const footer = isRecord(value.footer) ? value.footer : {};
  const availability = isRecord(value.availability) && AVAILABILITY_STATUSES.includes(value.availability.status as Availability["status"])
    ? { status: value.availability.status as Availability["status"], text: text(value.availability.text, 80) } : null;
  const footerButton = button(footer.cta);
  const timeZone = typeof footer.time_zone === "string" && /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+){0,2}$/.test(footer.time_zone) ? footer.time_zone : null;
  return {
    header: links(value.header, 7),
    more: links(value.more, 30),
    footer_links: links(value.footer_links, 30),
    cta: button(value.cta),
    availability: availability && availability.text ? availability : null,
    footer: {
      tagline: text(footer.tagline, 200) || headline,
      cta: footerButton && isRecord(footer.cta) ? { ...footerButton, title: text(footer.cta.title, 120) } : null,
      note: text(footer.note, 120),
      time_zone: timeZone,
      back_to_top: footer.back_to_top !== false,
    },
  };
}
