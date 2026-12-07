import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, isDeferred, type PublicRead, type Settled } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import type { components } from "./schema.generated";

export type Summary = components["schemas"]["PublicArticleSummary"];
export type ArticleIndex = components["schemas"]["PublicArticleIndex"];
export type ReadingArticle = components["schemas"]["PublicReadingArticle"] & { related: Summary[] };
export type ArticlePage = {
  count: number; page: number; pages: number; results: Summary[];
  topics: components["schemas"]["PublicCategory"][];
  tags: components["schemas"]["PublicTag"][];
};

function validArticlePage(value: unknown): value is ArticlePage {
  if (!isRecord(value)) return false;
  return Array.isArray(value.results) && Array.isArray(value.topics) && Array.isArray(value.tags) &&
    typeof value.page === "number" && typeof value.pages === "number";
}

/** Every published article (capped at 500 by the backend), with topics and tags, for the Insights page. */
export async function getArticleIndex(): Promise<Settled<ArticleIndex>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.articles, PUBLIC_TAGS.topics);
  const result = await fetchPublic("/api/v1/public/articles/index", (value): value is ArticleIndex =>
    isRecord(value) && Array.isArray(value.results) && Array.isArray(value.topics) && Array.isArray(value.tags));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}

/** Metadata variant of `getArticleIndex`: never throws (see `getReadingArticleMetadata`). */
export async function getArticleIndexMetadata(): Promise<PublicRead<ArticleIndex>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.articles, PUBLIC_TAGS.topics);
  let result: Settled<ArticleIndex>;
  try {
    result = await fetchPublic("/api/v1/public/articles/index", (value): value is ArticleIndex =>
      isRecord(value) && Array.isArray(value.results) && Array.isArray(value.topics) && Array.isArray(value.tags));
  } catch {
    cacheLife({ stale: 0, revalidate: 0, expire: 1 });
    return { ok: false, unavailable: true };
  }
  if (isDeferred(result)) {
    cacheLife({ stale: 0, revalidate: 0, expire: 1 });
    return { ok: false, unavailable: true };
  }
  cacheLife("public");
  return result;
}

function validReadingArticle(value: unknown): value is ReadingArticle {
  if (!isRecord(value)) return false;
  return typeof value.safe_html === "string" && typeof value.title === "string" &&
    Array.isArray(value.related) && Array.isArray(value.references) && Array.isArray(value.headings);
}

/**
 * One article list page. `path` is "" for the full list or "/topic/<slug>" / "/tag/<slug>".
 * `query` is a plain string: cache arguments must be serializable (URLSearchParams is not).
 */
export async function getArticlePage(path: string, query: string): Promise<Settled<ArticlePage>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.articles);
  const result = await fetchPublic(`/api/v1/public/articles${path}${query ? `?${query}` : ""}`, validArticlePage);
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}

export async function getReadingArticle(slug: string): Promise<Settled<ReadingArticle>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.articles);
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
    cacheLife("public");
    return { ok: false, notFound: true };
  }
  const result = await fetchPublic(`/api/v1/public/articles/${encodeURIComponent(slug)}`, validReadingArticle);
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}

/**
 * Metadata variant of `getReadingArticle`. It never throws: a backend failure is returned as
 * `{ ok: false, unavailable: true }` with a no-storage lifetime, so it is not cached. Throwing from a
 * cache fill inside `generateMetadata` stalled the response on partially prerendered routes
 * (phase 4b report, root cause). The page body keeps its own read, so stale-on-error still applies there.
 */
export async function getReadingArticleMetadata(slug: string): Promise<PublicRead<ReadingArticle>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.articles);
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
    cacheLife("public");
    return { ok: false, notFound: true };
  }
  let result: Settled<ReadingArticle>;
  try {
    result = await fetchPublic(`/api/v1/public/articles/${encodeURIComponent(slug)}`, validReadingArticle);
  } catch {
    cacheLife({ stale: 0, revalidate: 0, expire: 1 });
    return { ok: false, unavailable: true };
  }
  if (isDeferred(result)) {
    cacheLife({ stale: 0, revalidate: 0, expire: 1 });
    return { ok: false, unavailable: true };
  }
  cacheLife("public");
  return result;
}

export function articleCanonical(slug: string): string {
  return new URL(`/insights/${encodeURIComponent(slug)}`, process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").href;
}

/** The "Updated" date of an article: its updated_at when that is more than one day after publishing, else null. */
export function articleUpdatedAt(article: { published_at: string | null; updated_at?: string | null }): string | null {
  if (!article.published_at || !article.updated_at) return null;
  const published = Date.parse(article.published_at);
  const updated = Date.parse(article.updated_at);
  if (Number.isNaN(published) || Number.isNaN(updated)) return null;
  return updated - published > 86_400_000 ? article.updated_at : null;
}
