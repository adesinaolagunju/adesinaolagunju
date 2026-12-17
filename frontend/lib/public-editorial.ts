import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { parsePrice, type ServicePrice } from "@/lib/price";

export type EditorialItem = {
  name: string; slug: string; contribution: string; category: string; public_url: string;
  book_title?: string; book_url?: string; enquiry_url?: string; available?: boolean;
};

export async function getEditorial(kind: "influences" | "services"): Promise<Settled<EditorialItem[]>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.editorial);
  const result = await fetchPublic(`/api/v1/public/${kind}`,
    (value): value is { results: EditorialItem[] } => isRecord(value) && Array.isArray(value.results));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result as Settled<EditorialItem[]>;
  return { ok: true, data: result.data.results };
}

/** A published service (phase 5b payload). `summary` is the stored contribution. */
export type PublicService = {
  name: string; slug: string; summary: string; category: string; public_url: string;
  enquiry_url: string; available: boolean; deliverables: string[]; technologies: string[];
  related_projects: { title: string; slug: string; cover: { url: string; alt: string; width: number; height: number } | null }[];
  /** The code of one of the owner's enquiry types (see the contact form). */
  enquiry_type: string;
  /** Phase R10: null unless "Service prices" is switched on and this service shows a price. */
  price: ServicePrice | null;
};

export async function getServices(): Promise<Settled<PublicService[]>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.editorial);
  const result = await fetchPublic("/api/v1/public/services",
    (value): value is { results: PublicService[] } => isRecord(value) && Array.isArray(value.results));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result as Settled<PublicService[]>;
  return { ok: true, data: result.data.results.map((item) => ({
    ...item, summary: typeof item.summary === "string" ? item.summary : "",
    deliverables: Array.isArray(item.deliverables) ? item.deliverables : [],
    technologies: Array.isArray(item.technologies) ? item.technologies : [],
    related_projects: Array.isArray(item.related_projects) ? item.related_projects : [],
    price: parsePrice(item.price),
  })) };
}
