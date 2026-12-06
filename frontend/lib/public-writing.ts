import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, type Settled, isDeferred } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import type { components } from "./schema.generated";

export type PublicWriting = components["schemas"]["PublicWriting"];
export type PublicTaxonomy = components["schemas"]["PublicTaxonomy"];

export type WritingQuery = { category?: string; tag?: string; search?: string };


function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function validPayload(value: unknown): value is PublicWriting {
  if (!isRecord(value)) return false;
  if (typeof value.slug !== "string" || typeof value.display_name !== "string" || typeof value.headline !== "string") return false;
  if (typeof value.article_count !== "number") return false;
  if (!Array.isArray(value.navigation) || !Array.isArray(value.categories) || !Array.isArray(value.tags) || !Array.isArray(value.articles)) return false;
  for (const key of ["active_category", "active_tag", "search"]) {
    if (typeof value[key] !== "string") return false;
  }
  return value.articles.every((item) => isRecord(item) && typeof item.slug === "string" && typeof item.title === "string");
}

/** Writing listing for a category/tag/search. Arguments are plain strings, so the cache key is the query. */
export async function getPublicWriting(query: WritingQuery = {}): Promise<Settled<PublicWriting>> {
  "use cache: remote";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.articles);
  const params = new URLSearchParams();
  if (query.category) params.set("category", query.category.slice(0, 120));
  if (query.tag) params.set("tag", query.tag.slice(0, 120));
  if (query.search) params.set("search", query.search.slice(0, 150));
  const result = await fetchPublic(`/api/v1/public/writing?${params}`, validPayload);
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}
