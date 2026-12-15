import { toLocalDateTime, toUtcDateTime } from "@/lib/dates";
import type { DateValue } from "@/components/admin/ui/fields";

/**
 * The case-study form model (phase 6b). The backend nests sections, metrics, links and images in the project
 * payload, so one save covers the whole case study. The shape matches the existing portfolio API.
 */
export type Section = { id?: number; kind: string; slug: string; title: string; body: string; position: number; status: string };
export type Metric = { id?: number; label: string; value: string; evidence_note: string; claim_approved: boolean; position: number };
export type Link = { id?: number; label: string; url: string; kind: string; is_public: boolean; position: number };
export type Image = { id?: number; asset: number | null; role: string; caption: string; position: number; is_confidential: boolean };

export type Project = {
  id?: number; revision?: number; title: string; slug: string; categories: number[]; classification: string; summary: string; role: string;
  problem: string; solution: string; architecture: string; outcomes: string; lessons: string;
  start: DateValue; end: DateValue; is_ongoing: boolean; is_confidential: boolean; private_note: string;
  featured: boolean; featured_order: number; technologies: number[]; status: string; publish_local: string;
  cover_asset_id: number | null; sections: Section[]; metrics: Metric[]; links: Link[]; images: Image[];
  work_type: string; meta_title: string; meta_description: string;
};

/** Section presets. Features and Engineering decisions are custom sections with their own titles. */
export const SECTION_PRESETS: { kind: string; title: string; label: string }[] = [
  { kind: "problem", title: "Problem", label: "Problem" },
  { kind: "solution", title: "Solution", label: "Solution" },
  { kind: "architecture", title: "Architecture", label: "Architecture" },
  { kind: "custom", title: "Features", label: "Features" },
  { kind: "custom", title: "Engineering decisions", label: "Engineering decisions" },
  { kind: "outcome", title: "Outcomes", label: "Outcomes" },
  { kind: "lessons", title: "Lessons and limitations", label: "Lessons & limitations" },
];

export const CLASSIFICATIONS = [
  { value: "creative_work", label: "Other creative work" }, { value: "software", label: "Software application" },
  { value: "website", label: "Website" }, { value: "web_app", label: "Web application" }, { value: "mobile_app", label: "Mobile application" },
];

const EMPTY_DATE: DateValue = { precision: "", year: null, month: null, day: null };

export function emptyProject(): Project {
  return {
    title: "", slug: "", categories: [], classification: "creative_work", summary: "", role: "", problem: "", solution: "",
    architecture: "", outcomes: "", lessons: "", start: EMPTY_DATE, end: EMPTY_DATE, is_ongoing: false, is_confidential: false,
    private_note: "", featured: false, featured_order: 0, technologies: [], status: "draft", publish_local: "", cover_asset_id: null,
    sections: [], metrics: [], links: [], images: [], work_type: "independent", meta_title: "", meta_description: "",
  };
}

type Raw = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));
const list = (value: unknown): Raw[] => (Array.isArray(value) ? value.filter((item): item is Raw => !!item && typeof item === "object") : []);
const dateFrom = (raw: Raw, prefix: string): DateValue => ({
  precision: (text(raw[`${prefix}_precision`]) || "") as DateValue["precision"],
  year: typeof raw[`${prefix}_year`] === "number" ? (raw[`${prefix}_year`] as number) : null,
  month: typeof raw[`${prefix}_month`] === "number" ? (raw[`${prefix}_month`] as number) : null,
  day: typeof raw[`${prefix}_day`] === "number" ? (raw[`${prefix}_day`] as number) : null,
});

/** The API project (as returned by the admin endpoints) to the form model. Unknown fields are ignored. */
export function projectFrom(raw: Raw, cover: number | null): Project {
  const base = emptyProject();
  return {
    ...base,
    id: typeof raw.id === "number" ? raw.id : undefined,
    revision: typeof raw.revision === "number" ? raw.revision : undefined,
    title: text(raw.title), slug: text(raw.slug), categories: Array.isArray(raw.categories) ? raw.categories.filter((value): value is number => typeof value === "number") : [], classification: text(raw.classification) || "creative_work",
    summary: text(raw.summary), role: text(raw.role), problem: text(raw.problem), solution: text(raw.solution),
    architecture: text(raw.architecture), outcomes: text(raw.outcomes), lessons: text(raw.lessons),
    start: dateFrom(raw, "start"), end: dateFrom(raw, "end"), is_ongoing: raw.is_ongoing === true,
    is_confidential: raw.is_confidential === true, private_note: text(raw.private_note), featured: raw.featured === true,
    featured_order: typeof raw.featured_order === "number" ? raw.featured_order : 0,
    technologies: Array.isArray(raw.technologies) ? raw.technologies.filter((value): value is number => typeof value === "number") : [],
    status: text(raw.status) || "draft", publish_local: toLocalDateTime(typeof raw.publish_at === "string" ? raw.publish_at : null),
    work_type: text(raw.work_type) || "independent", meta_title: text(raw.meta_title), meta_description: text(raw.meta_description),
    cover_asset_id: cover,
    sections: list(raw.sections).map((section) => ({ id: typeof section.id === "number" ? section.id : undefined, kind: text(section.kind),
      slug: text(section.slug), title: text(section.title), body: text(section.body), position: typeof section.position === "number" ? section.position : 0,
      status: text(section.status) || "draft" })),
    metrics: list(raw.metrics).map((metric) => ({ id: typeof metric.id === "number" ? metric.id : undefined, label: text(metric.label),
      value: text(metric.value), evidence_note: text(metric.evidence_note), claim_approved: metric.claim_approved === true,
      position: typeof metric.position === "number" ? metric.position : 0 })),
    links: list(raw.links).map((link) => ({ id: typeof link.id === "number" ? link.id : undefined, label: text(link.label), url: text(link.url),
      kind: text(link.kind) || "other", is_public: link.is_public === true, position: typeof link.position === "number" ? link.position : 0 })),
    images: list(raw.project_media).map((media) => ({ id: typeof media.id === "number" ? media.id : undefined,
      asset: typeof media.asset === "number" ? media.asset : null, role: text(media.role) || "gallery", caption: text(media.caption),
      position: typeof media.position === "number" ? media.position : 0, is_confidential: media.is_confidential === true })),
  };
}

/** The live URL and repository URL are stored as links of kind "demo" and "repository". */
export function linkValue(project: Project, kind: "demo" | "repository"): string {
  return project.links.find((link) => link.kind === kind)?.url ?? "";
}
export function withLinkValue(project: Project, kind: "demo" | "repository", url: string): Project {
  const others = project.links.filter((link) => link.kind !== kind);
  const existing = project.links.find((link) => link.kind === kind);
  const label = kind === "demo" ? "Live site" : "Repository";
  if (!url.trim()) return { ...project, links: others };
  return { ...project, links: [...others, { ...(existing?.id ? { id: existing.id } : {}), label, url: url.trim(), kind, is_public: true, position: 0 }] };
}

/** The save payload. Empty sections, metrics and links are dropped; positions follow the order on screen. */
export function payloadFor(project: Project, profile: number): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    title: project.title, slug: project.slug, categories: project.categories, classification: project.classification,
    summary: project.summary, role: project.role, problem: project.problem, solution: project.solution,
    architecture: project.architecture, outcomes: project.outcomes, lessons: project.lessons,
    start_precision: project.start.precision, start_year: project.start.year, start_month: project.start.month, start_day: project.start.day,
    end_precision: project.end.precision, end_year: project.end.year, end_month: project.end.month, end_day: project.end.day,
    is_ongoing: project.is_ongoing, is_confidential: project.is_confidential, private_note: project.private_note,
    featured: project.featured, featured_order: project.featured_order, technologies: project.technologies,
    status: project.status, cover_asset_id: project.cover_asset_id, work_type: project.work_type, meta_title: project.meta_title, meta_description: project.meta_description,
    publish_at: toUtcDateTime(project.publish_local, null),
    // A section is optional: it is saved only when it has text.
    sections: project.sections.filter((section) => section.body.trim()).map((section, index) => ({
      ...(section.id ? { id: section.id } : {}), kind: section.kind, slug: section.slug || section.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
      title: section.title, body: section.body, position: index, status: section.status })),
    metrics: project.metrics.filter((metric) => [metric.label, metric.value, metric.evidence_note].some((value) => value.trim())).map((metric, index) => ({
      ...(metric.id ? { id: metric.id } : {}), label: metric.label, value: metric.value, evidence_note: metric.evidence_note,
      claim_approved: metric.claim_approved, position: index })),
    links: project.links.filter((link) => link.url.trim()).map((link, index) => ({ ...(link.id ? { id: link.id } : {}), label: link.label,
      url: link.url, kind: link.kind, is_public: link.is_public, position: index })),
    project_media: project.images.filter((image) => image.asset !== null).map((image, index) => ({ ...(image.id ? { id: image.id } : {}),
      asset: image.asset, role: image.role, caption: image.caption, position: index, is_confidential: image.is_confidential })),
  };
  if (project.id !== undefined && project.revision !== undefined) payload.expected_revision = project.revision;
  else payload.profile = profile;
  return payload;
}
