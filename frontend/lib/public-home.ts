import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { parseTestimonials, type Testimonial } from "@/lib/testimonials";
import { parseStats, type Stat } from "@/lib/extras";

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
  /** Phase R5: the blocks to show, in order (Studio ▸ Site ▸ Home page). */
  layout: HomeBlock[];
  services: { title: string; slug: string; description: string; available: boolean }[];
  skill_groups: { name: string; skills: string[] }[];
  credentials: { title: string; slug: string; issuer: string; year: number | null; verified: boolean; image: HomeImage | null }[];
  gallery: HomeCard[];
  /** Phase R10: empty unless Testimonials is switched on (Studio ▸ Site ▸ Features). */
  testimonials: Testimonial[];
  /** Phase R10 part 2: the stats band (empty unless the block is on). */
  stats: Stat[];
};

export const HOME_BLOCK_KINDS = ["highlights", "stats", "pillars", "featured_work", "journey", "insights", "initiatives", "services",
  "skills", "certifications", "gallery", "testimonials", "closing"] as const;
export type HomeBlockKind = (typeof HOME_BLOCK_KINDS)[number];
export type HomeBlock = { kind: HomeBlockKind; title: string; intro: string; limit?: number; source?: "featured" | "latest" };

/** The launch page, used when the payload has no layout (an older cached response). */
export const LAUNCH_LAYOUT: HomeBlock[] = [
  { kind: "highlights", title: "Highlights", intro: "" },
  { kind: "pillars", title: "What guides the work", intro: "" },
  { kind: "featured_work", title: "Selected work", intro: "", limit: 3, source: "featured" },
  { kind: "journey", title: "The journey so far", intro: "", limit: 3 },
  { kind: "insights", title: "Latest insights", intro: "", limit: 3, source: "featured" },
  { kind: "initiatives", title: "Teaching and initiatives", intro: "", limit: 3 },
  { kind: "closing", title: "", intro: "" },
];

function isKind(value: unknown): value is HomeBlockKind {
  return typeof value === "string" && (HOME_BLOCK_KINDS as readonly string[]).includes(value);
}

/** A validated layout; anything malformed is dropped, and a missing layout is the launch page. */
export function parseLayout(value: unknown): HomeBlock[] {
  if (!Array.isArray(value)) return LAUNCH_LAYOUT;
  const seen = new Set<string>();
  return value.flatMap((entry): HomeBlock[] => {
    if (!isRecord(entry) || !isKind(entry.kind) || seen.has(entry.kind)) return [];
    seen.add(entry.kind);
    const block: HomeBlock = {
      kind: entry.kind,
      title: typeof entry.title === "string" ? entry.title.slice(0, 120) : "",
      intro: typeof entry.intro === "string" ? entry.intro.slice(0, 300) : "",
    };
    if (typeof entry.limit === "number" && Number.isInteger(entry.limit)) block.limit = Math.min(16, Math.max(1, entry.limit));
    if (entry.source === "featured" || entry.source === "latest") block.source = entry.source;
    return [block];
  });
}

function list<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

function validHomepage(value: unknown): value is Homepage {
  return isRecord(value) && typeof value.name === "string" && Array.isArray(value.projects) &&
    Array.isArray(value.articles) && Array.isArray(value.photos) && Array.isArray(value.initiatives) &&
    Array.isArray(value.programmes) && Array.isArray(value.milestones);
}

/** The homepage aggregates several collections, so it carries all of their tags. */
export async function getHomepage(): Promise<Settled<Homepage>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.site, PUBLIC_TAGS.identity, PUBLIC_TAGS.portfolio,
    PUBLIC_TAGS.articles, PUBLIC_TAGS.gallery, PUBLIC_TAGS.professional, PUBLIC_TAGS.home, PUBLIC_TAGS.career,
    PUBLIC_TAGS.editorial);
  const result = await fetchPublic("/api/v1/public/homepage", validHomepage);
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result;
  const data = result.data as Homepage & Record<string, unknown>;
  return { ok: true, data: { ...data, layout: parseLayout(data.layout), services: list(data.services),
    skill_groups: list(data.skill_groups), credentials: list(data.credentials), gallery: list(data.gallery),
    testimonials: parseTestimonials(data.testimonials), stats: parseStats(data.stats) } };
}
