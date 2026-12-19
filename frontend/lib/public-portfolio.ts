import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, UpstreamUnavailableError, type Settled, isDeferred, type PublicRead } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { getPublicSite } from "@/lib/public-site";
import { portfolioExternalUrl, portfolioMediaUrl,
  type PublicLink, type PublicMetric, type PublicPortfolio, type PublicProjectDetail,
  type PublicProjectMedia, type PublicProjectSummary, type PublicSection, type PublicTechnology } from "@/lib/portfolio";

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function nullableNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function technology(value: unknown): PublicTechnology | null {
  if (!record(value) || typeof value.slug !== "string" || typeof value.name !== "string") return null;
  return { slug: value.slug, name: value.name, position: typeof value.position === "number" ? value.position : 0 };
}

function cover(value: unknown) {
  if (!record(value)) return null;
  const url = portfolioMediaUrl(value.url);
  if (!url || typeof value.alt !== "string" || typeof value.width !== "number" || typeof value.height !== "number") return null;
  return { url, alt: value.alt, width: value.width, height: value.height,
    caption: text(value.caption), credit: text(value.credit) };
}

function summary(value: unknown): PublicProjectSummary | null {
  if (!record(value) || typeof value.slug !== "string" || typeof value.title !== "string") return null;
  return {
    slug: value.slug, title: value.title,
    categories: Array.isArray(value.categories) ? value.categories.filter((item): item is string => typeof item === "string") : [], classification: text(value.classification) || "creative_work",
    application_category: text(value.application_category), operating_system: text(value.operating_system), summary: text(value.summary),
    role: text(value.role), start_precision: text(value.start_precision), start_year: nullableNumber(value.start_year),
    start_month: nullableNumber(value.start_month), start_day: nullableNumber(value.start_day),
    end_precision: text(value.end_precision), end_year: nullableNumber(value.end_year),
    end_month: nullableNumber(value.end_month), end_day: nullableNumber(value.end_day),
    is_ongoing: value.is_ongoing === true, featured: value.featured === true,
    featured_order: typeof value.featured_order === "number" ? value.featured_order : 0,
    technologies: Array.isArray(value.technologies) ? value.technologies.flatMap((item) => technology(item) ?? []) : [],
    cover: cover(value.cover),
  } as PublicProjectSummary;
}

function section(value: unknown): PublicSection | null {
  if (!record(value) || typeof value.slug !== "string" || typeof value.title !== "string") return null;
  return { kind: (typeof value.kind === "string" ? value.kind : "custom") as PublicSection["kind"],
    slug: value.slug, title: value.title, body: text(value.body),
    position: typeof value.position === "number" ? value.position : 0 } as PublicSection;
}

function metric(value: unknown): PublicMetric | null {
  if (!record(value) || typeof value.label !== "string" || typeof value.value !== "string") return null;
  return { label: value.label, value: value.value, evidence_note: text(value.evidence_note) } as PublicMetric;
}

function link(value: unknown): PublicLink | null {
  if (!record(value) || typeof value.label !== "string") return null;
  const url = portfolioExternalUrl(value.url);
  if (!url) return null;
  return { label: value.label, url, kind: (typeof value.kind === "string" ? value.kind : "other") as PublicLink["kind"] } as PublicLink;
}

function media(value: unknown): PublicProjectMedia | null {
  if (!record(value)) return null;
  const url = portfolioMediaUrl(value.url);
  if (!url || typeof value.alt !== "string" || typeof value.width !== "number" || typeof value.height !== "number") return null;
  return { url, alt: value.alt, width: value.width, height: value.height, caption: text(value.caption),
    credit: text(value.credit), role: text(value.role) } as PublicProjectMedia;
}

/** Normalises a case-study payload (public detail, or the admin preview since R9). */
export function detail(value: unknown): PublicProjectDetail | null {
  const source = record(value) ? value : null;
  const base = source ? summary(source) : null;
  if (!source || !base) return null;
  const arrayOf = (key: string): unknown[] => Array.isArray(source[key]) ? source[key] as unknown[] : [];
  return {
    ...base,
    problem: text(source.problem), solution: text(source.solution), architecture: text(source.architecture),
    outcomes: text(source.outcomes), lessons: text(source.lessons),
    sections: arrayOf('sections').flatMap((item) => section(item) ?? []),
    metrics: arrayOf('metrics').flatMap((item) => metric(item) ?? []),
    links: arrayOf('links').flatMap((item) => link(item) ?? []),
    media: arrayOf('media').flatMap((item) => media(item) ?? []),
    related_projects: arrayOf('related_projects').flatMap((item) => summary(item) ?? []),
  } as PublicProjectDetail;
}

function validPortfolio(value: unknown): value is Record<string, unknown> {
  return record(value) && typeof value.slug === "string" && typeof value.display_name === "string" &&
    Array.isArray(value.navigation) && Array.isArray(value.categories) && Array.isArray(value.technologies) &&
    Array.isArray(value.projects);
}

/**
 * Portfolio list. Returns notFound when the portfolio is not in the site navigation
 * (the section is switched off), so the page 404s instead of showing an empty shell.
 */
export async function getPublicPortfolio(options: { category?: string; technology?: string } = {}): Promise<Settled<PublicPortfolio>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.portfolio, PUBLIC_TAGS.site);
  const siteResult = await getPublicSite();
  if (!siteResult.ok) {
    if (isDeferred(siteResult)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
    return siteResult;
  }
  if (!siteResult.data.navigation.includes("work")) {
    cacheLife("public");
    return { ok: false, notFound: true };
  }
  const query = new URLSearchParams();
  if (options.category) query.set("category", options.category.slice(0, 100));
  if (options.technology) query.set("technology", options.technology.slice(0, 120));
  const result = await fetchPublic(`/api/v1/public/portfolio${query.size ? `?${query}` : ""}`, validPortfolio);
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result;
  const value = result.data;
  return {
    ok: true,
    data: {
      slug: value.slug as string, display_name: value.display_name as string, headline: text(value.headline),
      navigation: (value.navigation as unknown[]).filter((item): item is string => typeof item === "string"),
      categories: (value.categories as unknown[]).filter((item): item is string => typeof item === "string"),
      technologies: (value.technologies as unknown[]).flatMap((item) => technology(item) ?? []),
      active_category: text(value.active_category), active_technology: text(value.active_technology),
      projects: (value.projects as unknown[]).flatMap((item) => summary(item) ?? []),
    } as PublicPortfolio,
  };
}

export async function getPublicProject(slug: string): Promise<Settled<PublicProjectDetail>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.portfolio, PUBLIC_TAGS.site);
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(slug)) {
    cacheLife("public");
    return { ok: false, notFound: true };
  }
  const siteResult = await getPublicSite();
  if (!siteResult.ok) {
    if (isDeferred(siteResult)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
    return siteResult;
  }
  if (!siteResult.data.navigation.includes("work")) {
    cacheLife("public");
    return { ok: false, notFound: true };
  }
  const result = await fetchPublic(`/api/v1/public/portfolio/${slug}`, (value): value is Record<string, unknown> => record(value));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result;
  const project = detail(result.data);
  if (!project) throw new UpstreamUnavailableError("Public backend returned an unexpected project payload.");
  return { ok: true, data: project };
}

/** Metadata variant of `getPublicProject`: never throws (see `getReadingArticleMetadata`). */
export async function getPublicProjectMetadata(slug: string): Promise<PublicRead<PublicProjectDetail>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.portfolio);
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(slug)) {
    cacheLife("public");
    return { ok: false, notFound: true };
  }
  let result: Settled<Record<string, unknown>>;
  try {
    result = await fetchPublic(`/api/v1/public/portfolio/${slug}`, (value): value is Record<string, unknown> => record(value));
  } catch {
    cacheLife({ stale: 0, revalidate: 0, expire: 1 });
    return { ok: false, unavailable: true };
  }
  if (isDeferred(result)) {
    cacheLife({ stale: 0, revalidate: 0, expire: 1 });
    return { ok: false, unavailable: true };
  }
  if (!result.ok) {
    cacheLife("public");
    return result;
  }
  const project = detail(result.data);
  cacheLife("public");
  if (!project) return { ok: false, notFound: true };
  return { ok: true, data: project };
}
