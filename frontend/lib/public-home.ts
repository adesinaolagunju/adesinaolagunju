import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";

export type HomeImage = { url: string; alt: string; width: number; height: number; focal_x: number; focal_y: number };
export type HomeCard = { title: string; slug: string; description: string; image: HomeImage | null };
export type Homepage = { name: string; headline: string; bio: string; portrait: HomeImage | null;
  projects: HomeCard[]; articles: HomeCard[]; photos: HomeCard[]; initiatives: HomeCard[]; programmes: HomeCard[];
  milestones: { title: string; body: string; year?: number | null }[]; philosophy: { title: string; body: string } | null;
  enquiry_url: string };

function validHomepage(value: unknown): value is Homepage {
  return isRecord(value) && typeof value.name === "string" && Array.isArray(value.projects) &&
    Array.isArray(value.articles) && Array.isArray(value.photos) && Array.isArray(value.initiatives) &&
    Array.isArray(value.programmes) && Array.isArray(value.milestones);
}

/** The homepage aggregates several collections, so it carries all of their tags. */
export async function getHomepage(): Promise<Settled<Homepage>> {
  "use cache: remote";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.site, PUBLIC_TAGS.identity, PUBLIC_TAGS.portfolio,
    PUBLIC_TAGS.articles, PUBLIC_TAGS.gallery, PUBLIC_TAGS.professional);
  const result = await fetchPublic("/api/v1/public/homepage", validHomepage);
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}
