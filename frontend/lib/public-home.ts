import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";

export type HomeImage = { url: string; alt: string; width: number; height: number; focal_x: number; focal_y: number };
export type HomeCard = { title: string; slug: string; description: string; image: HomeImage | null };
export type HomeProject = HomeCard & { work_type: string };
export type HomeArticle = HomeCard & { published_at: string | null; reading_time: number };
export type HomeInitiative = HomeCard & { stage: string };
export type Homepage = { name: string; headline: string; bio: string; portrait: HomeImage | null;
  projects: HomeProject[]; articles: HomeArticle[]; photos: HomeCard[]; initiatives: HomeInitiative[]; programmes: HomeCard[];
  milestones: { title: string; body: string; year?: number | null }[]; philosophy: { title: string; body: string } | null;
  enquiry_url: string;
  /** Up to three lines, verified facts only. */
  brand_statement: string[];
  /** Up to five verified facts. */
  highlights: string[];
  closing_invitation: string;
  /** The first published story chapter, cut at a sentence end. Empty when there is no chapter. */
  story_excerpt: string;
  pillars: { title: string; body: string }[];
};

function validHomepage(value: unknown): value is Homepage {
  return isRecord(value) && typeof value.name === "string" && Array.isArray(value.projects) &&
    Array.isArray(value.articles) && Array.isArray(value.photos) && Array.isArray(value.initiatives) &&
    Array.isArray(value.programmes) && Array.isArray(value.milestones);
}

/** The homepage aggregates several collections, so it carries all of their tags. */
export async function getHomepage(): Promise<Settled<Homepage>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.site, PUBLIC_TAGS.identity, PUBLIC_TAGS.portfolio,
    PUBLIC_TAGS.articles, PUBLIC_TAGS.gallery, PUBLIC_TAGS.professional);
  const result = await fetchPublic("/api/v1/public/homepage", validHomepage);
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}
