import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";

export type NavigationKey = "about" | "experience" | "education" | "skills" | "certifications" | "resume" |
  "portfolio" | "work" | "writing" | "gallery" | "contact" | "initiatives" | "teaching" | "speaking" | "media" | "influences" | "services";
export const NAVIGATION: { key: NavigationKey; label: string; href: string }[] = [
  { key: "about", label: "About", href: "/about" },
  { key: "experience", label: "Experience", href: "/experience" },
  { key: "education", label: "Education", href: "/education" },
  { key: "skills", label: "Skills", href: "/skills" },
  { key: "certifications", label: "Certifications", href: "/certifications" },
  { key: "resume", label: "Résumé", href: "/resume" },
  { key: "portfolio", label: "Portfolio", href: "/portfolio" },
  { key: "work", label: "Work", href: "/work" },
  { key: "writing", label: "Writing", href: "/writing" },
  { key: "gallery", label: "Gallery", href: "/gallery" },
  { key: "initiatives", label: "Initiatives", href: "/initiatives" },
  { key: "teaching", label: "Teaching", href: "/teaching" },
  { key: "speaking", label: "Speaking", href: "/speaking" },
  { key: "media", label: "Media", href: "/media" },
  { key: "influences", label: "Influences", href: "/influences" },
  { key: "services", label: "Services", href: "/services" },
  { key: "contact", label: "Contact", href: "/contact" },
];

export type PublicContact = { email: string; whatsapp: string; location: string };
export type PublicSite = {
  slug: string;
  display_name: string;
  navigation: NavigationKey[];
  social_links: { label: string; url: string }[];
  contact: PublicContact;
};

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
  "use cache: remote";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.site);
  const slug = process.env.SITE_PROFILE_SLUG;
  if (!slug || !/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) throw new Error("SITE_PROFILE_SLUG is not configured.");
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
      return [{ label: entry.label, url: url.href }];
    } catch { return []; }
  });
  const contactRaw = isRecord(data.contact) ? data.contact : {};
  const email = typeof contactRaw.email === "string" && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contactRaw.email) ? contactRaw.email : "";
  const whatsappRaw = typeof contactRaw.whatsapp === "string" ? contactRaw.whatsapp.replace(/\D/g, "") : "";
  const whatsapp = /^\d{8,15}$/.test(whatsappRaw) ? whatsappRaw : "";
  const location = typeof contactRaw.location === "string" ? contactRaw.location.slice(0, 200) : "";
  return { ok: true, data: { slug, display_name: data.display_name as string, navigation, social_links, contact: { email, whatsapp, location } } };
}
