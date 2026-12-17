/** Phase R10: a published testimonial (only sent when Testimonials is switched on and permission is confirmed). */
export type TestimonialPhoto = { url: string; alt: string; width: number; height: number };
export type Testimonial = {
  slug: string; quote: string; author_name: string; author_role: string; author_company: string; author_url: string;
  photo: TestimonialPhoto | null; relationship: string;
  /** The slug of a published case study or service it is about, or null. */
  project: string | null; service: string | null; year: number | null; featured: boolean;
};

export const RELATIONSHIPS: Record<string, string> = {
  client: "Client", colleague: "Colleague", manager: "Manager", student: "Student", partner: "Partner", other: "Other",
};

const str = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const slugOrNull = (value: unknown) => (typeof value === "string" && /^[a-z0-9-]{1,120}$/.test(value) ? value : null);

function httpUrl(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

/** Validated testimonials; an entry without a quote or a name is dropped. */
export function parseTestimonials(value: unknown): Testimonial[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): Testimonial[] => {
    if (!entry || typeof entry !== "object") return [];
    const raw = entry as Record<string, unknown>;
    const quote = str(raw.quote, 1200);
    const author_name = str(raw.author_name, 120);
    if (!quote || !author_name) return [];
    const photoRaw = raw.photo && typeof raw.photo === "object" ? raw.photo as Record<string, unknown> : null;
    const photo = photoRaw && typeof photoRaw.url === "string" && typeof photoRaw.width === "number" && typeof photoRaw.height === "number"
      ? { url: photoRaw.url, alt: str(photoRaw.alt, 300), width: photoRaw.width, height: photoRaw.height } : null;
    return [{
      slug: str(raw.slug, 120), quote, author_name, author_role: str(raw.author_role, 120), author_company: str(raw.author_company, 120),
      author_url: httpUrl(raw.author_url), photo, relationship: typeof raw.relationship === "string" && raw.relationship in RELATIONSHIPS ? raw.relationship : "other",
      project: slugOrNull(raw.project), service: slugOrNull(raw.service),
      year: typeof raw.year === "number" && Number.isInteger(raw.year) ? raw.year : null, featured: raw.featured === true,
    }];
  }).slice(0, 100);
}

/** "CTO, Acme" or "Acme" or "". */
export function authorLine(item: Testimonial): string {
  return [item.author_role, item.author_company].filter(Boolean).join(", ");
}
