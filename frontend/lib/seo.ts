import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Metadata } from "next";
import { fetchPublic, isRecord, optionalPublic, readPublicOrUnavailable, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { cloudinaryCropUrl } from "@/lib/cloudinary-loader";
import { getPublicSite } from "./public-site";

export function siteOrigin(): string {
  try {
    const url = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000");
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error();
    return url.origin;
  } catch { return "http://localhost:3000"; }
}

export function canonical(path: string): string {
  return new URL(path, siteOrigin()).href;
}

/** The feeds every public page advertises in its head (Next writes them as <link rel="alternate">). */
export function feedAlternates(siteName: string): Record<string, { title: string; url: string }[]> {
  const title = siteName ? `${siteName} — Insights` : "Insights";
  return {
    "application/rss+xml": [{ title, url: canonical("/feed.xml") }],
    "application/feed+json": [{ title, url: canonical("/feed.json") }],
  };
}

export type SocialImage = { url: string; width: number; height: number; alt: string };

/** A 1200x630 cover, cropped by Cloudinary when it is hosted there. */
export function coverImage(url: string, alt: string): SocialImage {
  return { url: cloudinaryCropUrl(url), width: 1200, height: 630, alt };
}

/** The generated card of an item with no cover: /og/<kind>/<slug> (see app/og). */
export function cardImage(kind: "insights" | "work" | "albums" | "topics", slug: string, alt: string): SocialImage {
  return { url: canonical(`/og/${kind}/${encodeURIComponent(slug)}`), width: 1200, height: 630, alt };
}

export function pageMetadata(title: string, path: string, description?: string, image?: SocialImage): Metadata {
  const url = canonical(path);
  // Every page names its social image (1200x630): the item's cover or card, else the default. Pages that define their
  // own openGraph object would otherwise drop the file-based image, so it is always named here.
  const card = image ?? { url: canonical("/opengraph-image"), width: 1200, height: 630, alt: title };
  return { title, ...(description ? { description } : {}), alternates: { canonical: url, types: feedAlternates("") },
    openGraph: { type: "website", title, url, images: [card], ...(description ? { description } : {}) },
    twitter: { card: "summary_large_image", title, images: [card.url], ...(description ? { description } : {}) } };
}

type Identity = {
  slug: string; name: string; headline: string; description: string; same_as: string[];
  education: { name: string }[]; credentials: { name: string; issuer: string | null; slug: string; url: string | null }[];
  works: { title: string; path: string }[];
  qualifications: { name: string; field: string }[];
  experience: { role: string; organization: string | null; current: boolean }[];
  initiatives: { title: string; path: string }[];
  skills: string[]; portrait: string | null; contact_email?: string; location?: string;
};

/**
 * The name, headline and bio for the root layout's metadata. A separate cached read so that a deferred build
 * result (backend asleep) is cached as briefly-valid data, not as uncached data, which would block prerendering
 * of /_not-found. Returns null when nothing is published or the backend cannot answer.
 */
export async function rootIdentity(): Promise<{ name: string; headline: string; description: string } | null> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.identity, PUBLIC_TAGS.site);
  const slug = process.env.SITE_PROFILE_SLUG ?? "";
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
    cacheLife("public");
    return null;
  }
  const result = await fetchPublic(`/api/v1/public/structured-identity/${encodeURIComponent(slug)}`,
    (value): value is Identity => isRecord(value) && typeof value.name === "string");
  if (isDeferred(result)) {
    cacheLife({ stale: 60, revalidate: 60, expire: 300 });
    return null;
  }
  cacheLife("public");
  if (!result.ok) return null;
  return { name: result.data.name, headline: result.data.headline ?? "", description: result.data.description ?? "" };
}

/** Structured identity for JSON-LD. Cached with the site; notFound when no site is published. */
export async function getStructuredIdentity(): Promise<Settled<Identity>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.identity, PUBLIC_TAGS.site);
  const siteResult = await getPublicSite();
  if (!siteResult.ok) {
    if (isDeferred(siteResult)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
    return siteResult;
  }
  const slug = siteResult.data.slug;
  const result = await fetchPublic(`/api/v1/public/structured-identity/${encodeURIComponent(slug)}`,
    (value): value is Identity => isRecord(value) && value.slug === slug && Array.isArray(value.same_as) &&
      Array.isArray(value.education) && Array.isArray(value.credentials) && Array.isArray(value.works));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}

export function personSchema(identity: Identity) {
  return {
    "@type": "Person", "@id": `${canonical("/about")}#person`, name: identity.name,
    url: canonical("/about"),
    ...(identity.description ? { description: identity.description } : {}),
    ...(identity.portrait ? { image: identity.portrait } : {}),
    ...(identity.same_as.length ? { sameAs: identity.same_as } : {}),
    ...(identity.education.length ? { alumniOf: identity.education.map((item) =>
      ({ "@type": "EducationalOrganization", name: item.name })) } : {}),
    ...(identity.credentials.length || identity.qualifications?.length ? { hasCredential: [...identity.credentials.map((item) =>
      ({ "@type": "EducationalOccupationalCredential", name: item.name,
        ...(item.issuer ? { recognizedBy: { "@type": "Organization", name: item.issuer } } : {}) })),
      ...(identity.qualifications ?? []).map((item) => ({ "@type": "EducationalOccupationalCredential", name: item.name }))] } : {}),
    ...(identity.experience?.length ? { hasOccupation: identity.experience.map((item) =>
      ({ "@type": "Occupation", name: item.role })) } : {}),
    ...(identity.experience?.some((item) => item.current && item.organization) ? { worksFor: identity.experience
      .filter((item) => item.current && item.organization).map((item) => ({ "@type": "Organization", name: item.organization })) } : {}),
    ...(identity.skills?.length ? { knowsAbout: identity.skills } : {}),
    ...(identity.contact_email ? { contactPoint: [{ "@type": "ContactPoint", email: identity.contact_email, contactType: "inquiries" }] } : {}),
    ...(identity.works.length ? { subjectOf: identity.works.map((item) =>
      ({ "@type": "CreativeWork", name: item.title, url: canonical(item.path) })) } : {}),
  };
}

/** A description of at most `max` characters, cut at a word boundary (no ellipsis; the text is trimmed, never invented). */
export function clipDescription(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  return (space > 0 ? cut.slice(0, space) : clean.slice(0, max)).replace(/[\s,;:.-]+$/, "");
}

/**
 * A meta description of 70–160 characters built from the owner's data (`parts`), with the display name in a neutral
 * sentence when the parts are short. Never invents facts: the fallback only says what the site publishes.
 */
export function routeDescription(parts: string[], name: string): string {
  const base = parts.map((part) => part.replace(/\s+/g, " ").trim()).filter(Boolean).join(" ");
  const padded = base.length >= 70 ? base : `${base} ${name} publishes this work and related details on this website.`.trim();
  return clipDescription(padded.replace(/\s+/g, " ").trim(), 160);
}

/** The owner's display name from the published site (cached); a neutral word when no site is published. */
export async function publicName(): Promise<string> {
  const site = optionalPublic(await readPublicOrUnavailable(getPublicSite()));
  return site?.display_name || "this site";
}
