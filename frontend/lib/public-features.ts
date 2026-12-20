import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isDeferred, isRecord, type Settled } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { safeHref } from "@/lib/site-chrome";
import { parseTestimonials, type Testimonial } from "@/lib/testimonials";
import { siteProfile } from "@/lib/site-profile";

/** Phase R10: published testimonials (empty unless Testimonials is switched on). Featured first. */
export async function getTestimonials(): Promise<Settled<Testimonial[]>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.editorial);
  const result = await fetchPublic("/api/v1/public/testimonials",
    (value): value is { results: unknown[] } => isRecord(value) && Array.isArray(value.results));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result as Settled<Testimonial[]>;
  return { ok: true, data: parseTestimonials(result.data.results) };
}

/** Testimonials must never take a page down: a failed read shows none. */
export async function testimonialsOrNone(): Promise<Testimonial[]> {
  try {
    const result = await getTestimonials();
    return result.ok ? result.data : [];
  } catch {
    return [];
  }
}

export type LinkButton = { title: string; description: string; url: string; highlight: boolean };
export type LinksPage = { name: string; headline: string; portrait: { url: string; alt: string; width: number; height: number } | null; links: LinkButton[] };

/** Phase R10: the /links page (notFound when switched off). */
export async function getLinksPage(): Promise<Settled<LinksPage>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.editorial, PUBLIC_TAGS.identity);
  const site = await siteProfile();
  if (!site.ok) {
    if (isDeferred(site)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
    return site as Settled<LinksPage>;
  }
  const slug = site.data;
  const result = await fetchPublic(`/api/v1/public/links/${slug}`,
    (value): value is Record<string, unknown> => isRecord(value) && typeof value.name === "string" && Array.isArray(value.links));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result as Settled<LinksPage>;
  const data = result.data;
  const links = (data.links as unknown[]).flatMap((entry): LinkButton[] => {
    if (!isRecord(entry) || typeof entry.title !== "string" || typeof entry.url !== "string") return [];
    const url = safeHref(entry.url); // a path on this site, http(s), mailto: or tel: (the backend's rule)
    return url && entry.title.trim() ? [{ title: entry.title.slice(0, 80), description: typeof entry.description === "string" ? entry.description.slice(0, 120) : "",
      url, highlight: entry.highlight === true }] : [];
  }).slice(0, 50);
  const portraitRaw = isRecord(data.portrait) ? data.portrait : null;
  const portrait = portraitRaw && typeof portraitRaw.url === "string" && typeof portraitRaw.width === "number" && typeof portraitRaw.height === "number"
    ? { url: portraitRaw.url, alt: typeof portraitRaw.alt === "string" ? portraitRaw.alt : "", width: portraitRaw.width, height: portraitRaw.height } : null;
  return { ok: true, data: { name: data.name as string, headline: typeof data.headline === "string" ? data.headline.slice(0, 300) : "", portrait, links } };
}
