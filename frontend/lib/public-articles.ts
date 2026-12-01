import "server-only";
import { publicAbortSignal, publicBackendUrl } from "@/lib/upstream-timeout";
import { connection } from "next/server";
import type { components } from "./schema.generated";

export type Summary = components["schemas"]["PublicArticleSummary"];
export type ReadingArticle = components["schemas"]["PublicArticleDetail"] & { related: Summary[] };
export type ArticlePage = {
  count: number; page: number; pages: number; results: Summary[];
  categories: components["schemas"]["PublicCategory"][];
  tags: components["schemas"]["PublicTag"][];
};

async function fetchPublic(path: string): Promise<unknown | null> {
  await connection();
  try {
    const response = await fetch(new URL(path, publicBackendUrl), {
      cache: "no-store", redirect: "error", signal: publicAbortSignal(),
    });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}

export async function getArticlePage(path: string, params: URLSearchParams): Promise<ArticlePage | null> {
  const value = await fetchPublic(`/api/v1/public/articles${path}?${params}`);
  if (!value || typeof value !== "object") return null;
  const data = value as ArticlePage;
  return Array.isArray(data.results) && Array.isArray(data.categories) && Array.isArray(data.tags) &&
    typeof data.page === "number" && typeof data.pages === "number" ? data : null;
}

export async function getReadingArticle(slug: string): Promise<ReadingArticle | null> {
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) return null;
  const value = await fetchPublic(`/api/v1/public/articles/${encodeURIComponent(slug)}`);
  if (!value || typeof value !== "object") return null;
  const data = value as ReadingArticle;
  return typeof data.safe_html === "string" && typeof data.title === "string" &&
    Array.isArray(data.related) && Array.isArray(data.references) && Array.isArray(data.headings) ? data : null;
}

export function articleCanonical(slug: string): string {
  return new URL(`/articles/${encodeURIComponent(slug)}`, process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").href;
}
