import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { parseChrome, type SiteChrome } from "@/lib/site-chrome";
import { makeCopy, parseCopy, type Copy, type CopyKey } from "@/lib/site-copy";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { siteProfile } from "@/lib/site-profile";

export type NavigationKey = "about" | "experience" | "initiatives" | "services" | "work" | "insights" | "gallery" | "contact"
  | "now" | "uses" | "press" | "speaking" | "library";
/** Every key the backend may send. A key is shown only when the backend marks it published. */
export const NAVIGATION: { key: NavigationKey; label: string; href: string }[] = [
  { key: "about", label: "About", href: "/about" },
  { key: "work", label: "Work", href: "/work" },
  { key: "services", label: "Services", href: "/services" },
  { key: "insights", label: "Insights", href: "/insights" },
  { key: "gallery", label: "Gallery", href: "/gallery" },
  { key: "contact", label: "Contact", href: "/contact" },
  { key: "experience", label: "Experience", href: "/experience" },
  { key: "initiatives", label: "Initiatives", href: "/initiatives" },
  // Phase R6: simple pages, present only when switched on in Studio ▸ Site ▸ Pages.
  { key: "now", label: "Now", href: "/now" },
  { key: "uses", label: "Uses", href: "/uses" },
  { key: "press", label: "Press kit", href: "/press" },
  // Phase R10 part 3: present only when switched on in Studio ▸ Site ▸ Features.
  { key: "speaking", label: "Speaking", href: "/speaking" },
  { key: "library", label: "Library", href: "/library" },
];
/** Header order (phase 5b): Home is the wordmark; these follow it. */
export const HEADER_KEYS: NavigationKey[] = ["about", "work", "services", "insights", "gallery", "contact"];
/** Footer adds these after the header items. Privacy and the RSS feed are always listed in the footer. */
export const FOOTER_EXTRA_KEYS: NavigationKey[] = ["experience", "initiatives"];

export type PublicContact = { email: string; whatsapp: string; location: string };
export type SocialPlacement = "footer" | "contact" | "hero" | "header";
/** Phase R2: `platform` picks the icon; `placements` lists where the owner wants the link shown. */
export type PublicSocialLink = { label: string; url: string; platform: string; placements: SocialPlacement[]; primary: boolean };
const PLACEMENTS: SocialPlacement[] = ["footer", "contact", "hero", "header"];
export type PublicSite = {
  slug: string;
  display_name: string;
  /** The short headline from the profile. Used in the footer; empty when not set. */
  headline: string;
  navigation: NavigationKey[];
  social_links: PublicSocialLink[];
  contact: PublicContact;
  /** The contact form's Enquiry type list, in display order. Empty when the backend sends none. */
  enquiry_types: { value: string; label: string }[];
  /** Phase R4: menu groups, header button, availability and footer settings (Studio ▸ Site ▸ Header & footer). */
  chrome: SiteChrome;
  /** The résumé PDF is public (Contact & display ▸ Show download link). */
  show_resume: boolean;
  /** Phase R6: the owner's wording overrides (Studio ▸ Site ▸ Site text). */
  copy: Partial<Record<CopyKey, string>>;
  /** Phase R10: optional sections switched on in Studio ▸ Site ▸ Features (all off unless the backend says so). */
  features: SiteFeatures;
};

export type SiteFeatures = { testimonials: boolean; service_pricing: boolean; links_page: boolean; faq: boolean; awards: boolean; languages: boolean;
  speaking_page: boolean; library: boolean };
export const NO_FEATURES: SiteFeatures = { testimonials: false, service_pricing: false, links_page: false, faq: false, awards: false, languages: false,
  speaking_page: false, library: false };

export function parseFeatures(value: unknown): SiteFeatures {
  const raw = isRecord(value) ? value : {};
  return { testimonials: raw.testimonials === true, service_pricing: raw.service_pricing === true, links_page: raw.links_page === true,
    faq: raw.faq === true, awards: raw.awards === true, languages: raw.languages === true,
    speaking_page: raw.speaking_page === true, library: raw.library === true };
}

function validSitePayload(data: unknown, slug: string): data is Record<string, unknown> {
  return isRecord(data) && data.slug === slug && typeof data.display_name === "string" &&
    Array.isArray(data.navigation) && Array.isArray(data.social_links);
}

/**
 * The public site (navigation, social links, contact). Cached; every public page depends on it.
 * Throws when the backend is unavailable and nothing is cached. Returns notFound when the
 * profile has no published site settings.
 */
export async function getPublicSite(): Promise<Settled<PublicSite>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.site);
  const site = await siteProfile();
  if (!site.ok) {
    if (isDeferred(site)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
    return site as Settled<PublicSite>;
  }
  const slug = site.data;
  const result = await fetchPublic(`/api/v1/public/site-settings/${slug}`, (value): value is Record<string, unknown> =>
    validSitePayload(value, slug));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result;
  const data = result.data;
  const visibleKeys: unknown[] = data.navigation as unknown[];
  const navigation = NAVIGATION.filter((item) => visibleKeys.includes(item.key)).map((item) => item.key);
  const social_links = (data.social_links as unknown[]).flatMap((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.label !== "string" || typeof entry.url !== "string") return [];
    try {
      const url = new URL(entry.url);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return [];
      const platform = typeof entry.platform === "string" && /^[a-z_]{1,40}$/.test(entry.platform) ? entry.platform : "website";
      // Before R2 the backend sent no placements: every link then shows in the footer and on the contact page.
      const placements = Array.isArray(entry.placements)
        ? PLACEMENTS.filter((placement) => (entry.placements as unknown[]).includes(placement))
        : ["footer", "contact"] as SocialPlacement[];
      return [{ label: entry.label.slice(0, 80), url: url.href, platform, placements, primary: entry.primary === true }];
    } catch { return []; }
  });
  const contactRaw = isRecord(data.contact) ? data.contact : {};
  const email = typeof contactRaw.email === "string" && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contactRaw.email) ? contactRaw.email : "";
  const whatsappRaw = typeof contactRaw.whatsapp === "string" ? contactRaw.whatsapp.replace(/\D/g, "") : "";
  const whatsapp = /^\d{8,15}$/.test(whatsappRaw) ? whatsappRaw : "";
  const location = typeof contactRaw.location === "string" ? contactRaw.location.slice(0, 200) : "";
  const headline = typeof data.headline === "string" ? data.headline.slice(0, 300) : "";
  const enquiry_types = (Array.isArray(data.enquiry_types) ? data.enquiry_types as unknown[] : []).flatMap((entry: unknown) =>
    isRecord(entry) && typeof entry.value === "string" && /^[a-z0-9_-]{1,60}$/.test(entry.value) && typeof entry.label === "string" && entry.label.trim()
      ? [{ value: entry.value, label: entry.label.slice(0, 80) }] : []).slice(0, 100);
  const chrome = parseChrome(data.chrome, navigation, headline);
  return { ok: true, data: { slug, display_name: data.display_name as string, headline, navigation, social_links,
    contact: { email, whatsapp, location }, enquiry_types, chrome, show_resume: data.show_resume === true,
    copy: parseCopy(data.copy), features: parseFeatures(data.features) } };
}

/**
 * The public wording for server components: the owner's overrides when the site data is available, the defaults
 * otherwise (wording must never take a page down).
 */
export async function getSiteCopy(): Promise<Copy> {
  try {
    return makeCopy(optionalPublic(await readPublicOrUnavailable(getPublicSite()))?.copy);
  } catch {
    return makeCopy();
  }
}

/** Phase R10: the switched-on sections; all off when the site data is unavailable. */
export async function getSiteFeatures(): Promise<SiteFeatures> {
  try {
    return optionalPublic(await readPublicOrUnavailable(getPublicSite()))?.features ?? NO_FEATURES;
  } catch {
    return NO_FEATURES;
  }
}
