import "server-only";
import { publicAbortSignal, publicBackendUrl } from "@/lib/upstream-timeout";
import { connection } from "next/server";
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
    slug: value.slug, title: value.title, category: text(value.category), classification: text(value.classification) || "creative_work",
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

function detail(value: unknown): PublicProjectDetail | null {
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

async function fetchPortfolio(path: string): Promise<unknown | null> {
  await connection();
  const site = await getPublicSite();
  if (!site || !site.navigation.includes("portfolio")) return null;
  try {
    const response = await fetch(new URL(path, publicBackendUrl), {
      cache: "no-store", redirect: "error", signal: publicAbortSignal(),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch { return null; }
}

export async function getPublicPortfolio(options: { category?: string; technology?: string } = {}): Promise<PublicPortfolio | null> {
  const query = new URLSearchParams();
  if (options.category) query.set("category", options.category.slice(0, 100));
  if (options.technology) query.set("technology", options.technology.slice(0, 120));
  const value = await fetchPortfolio(`/api/v1/public/portfolio${query.size ? `?${query}` : ""}`);
  if (!record(value) || typeof value.slug !== "string" || typeof value.display_name !== "string" ||
      !Array.isArray(value.navigation) || !Array.isArray(value.categories) || !Array.isArray(value.technologies) ||
      !Array.isArray(value.projects)) return null;
  return {
    slug: value.slug, display_name: value.display_name, headline: text(value.headline),
    navigation: value.navigation.filter((item): item is string => typeof item === "string"),
    categories: value.categories.filter((item): item is string => typeof item === "string"),
    technologies: value.technologies.flatMap((item) => technology(item) ?? []),
    active_category: text(value.active_category), active_technology: text(value.active_technology),
    projects: value.projects.flatMap((item) => summary(item) ?? []),
  } as PublicPortfolio;
}

export async function getPublicProject(slug: string): Promise<PublicProjectDetail | null> {
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(slug)) return null;
  const value = await fetchPortfolio(`/api/v1/public/portfolio/${slug}`);
  return value ? detail(value) : null;
}
