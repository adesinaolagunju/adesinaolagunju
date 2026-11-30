import "server-only";
import { connection } from "next/server";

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

export type PublicSite = {
  slug: string;
  display_name: string;
  navigation: NavigationKey[];
  social_links: { label: string; url: string }[];
};

export async function getPublicSite(): Promise<PublicSite | null> {
  await connection();
  const slug = process.env.SITE_PROFILE_SLUG;
  if (!slug || !/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) return null;
  try {
    const response = await fetch(new URL(`/api/v1/public/site-settings/${slug}`, process.env.BACKEND_URL ?? "http://localhost:8000"), {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("slug" in data) || data.slug !== slug ||
        !("display_name" in data) || typeof data.display_name !== "string" ||
        !("navigation" in data) || !Array.isArray(data.navigation) ||
        !("social_links" in data) || !Array.isArray(data.social_links)) return null;
    const visibleKeys: unknown[] = data.navigation;
    const navigation = NAVIGATION.filter((item) => visibleKeys.includes(item.key)).map((item) => item.key);
    const social_links = data.social_links.flatMap((entry: unknown) => {
      if (!entry || typeof entry !== "object" || !("label" in entry) || typeof entry.label !== "string" ||
          !("url" in entry) || typeof entry.url !== "string") return [];
      try {
        const url = new URL(entry.url);
        if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return [];
        return [{ label: entry.label, url: url.href }];
      } catch { return []; }
    });
    return { slug, display_name: data.display_name, navigation, social_links };
  } catch {
    return null;
  }
}

export async function getPublicBio(site: PublicSite): Promise<{ name: string; bio: string } | null> {
  if (!site.navigation.includes("about")) return null;
  try {
    const response = await fetch(new URL(`/api/v1/public/profiles/${site.slug}`, process.env.BACKEND_URL ?? "http://localhost:8000"), {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("slug" in data) || data.slug !== site.slug ||
        !("display_name" in data) || typeof data.display_name !== "string" ||
        !("bio" in data) || typeof data.bio !== "string" || !data.bio.trim()) return null;
    return { name: data.display_name, bio: data.bio };
  } catch { return null; }
}
