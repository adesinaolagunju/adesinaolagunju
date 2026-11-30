import "server-only";
import { connection } from "next/server";

export type SearchResult = { group: string; title: string; snippet: string; url: string };
export type SearchResponse = { query: string; page: number; page_size: number; count: number; results: SearchResult[] };

export async function searchPublic(q: string, page = 1): Promise<SearchResponse | null> {
  await connection();
  try {
    const params = new URLSearchParams({ q, page: String(page) });
    const response = await fetch(new URL(`/api/v1/public/search?${params}`, process.env.BACKEND_URL ?? "http://localhost:8000"), {
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const data = await response.json() as SearchResponse;
    return Array.isArray(data.results) && typeof data.count === "number" ? data : null;
  } catch { return null; }
}
