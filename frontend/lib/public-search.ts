import "server-only";
import { connection } from "next/server";
import { fetchPublic, isDeferred, isRecord, UpstreamUnavailableError, type PublicResult } from "@/lib/public-fetch";

export type SearchResult = { group: string; title: string; snippet: string; url: string };
export type SearchResponse = { query: string; page: number; page_size: number; count: number; results: SearchResult[] };

/**
 * Site search is deliberately NOT cached: the query is visitor input, and search results must
 * reflect the live state of the backend. The dynamic read is explicit (`connection()` + no-store).
 */
export async function searchPublic(q: string, page = 1): Promise<PublicResult<SearchResponse>> {
  await connection();
  const params = new URLSearchParams({ q, page: String(page) });
  const result = await fetchPublic(`/api/v1/public/search?${params}`,
    (value): value is SearchResponse => isRecord(value) && Array.isArray(value.results) && typeof value.count === "number",
    { dynamic: true });
  if (isDeferred(result)) throw new UpstreamUnavailableError("Public backend unavailable.");
  return result;
}
