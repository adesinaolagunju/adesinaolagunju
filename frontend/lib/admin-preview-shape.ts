import type { ReadingArticle } from "@/lib/public-articles";

/** Phase R9 (pure, unit-tested): the shapes used by the Studio side-by-side preview. */

function validReadingArticle(value: Record<string, unknown>): value is ReadingArticle {
  return typeof value.safe_html === "string" && typeof value.title === "string" &&
    Array.isArray(value.related) && Array.isArray(value.references) && Array.isArray(value.headings);
}

/** The admin article preview, filled out to the public reading shape (no related articles; dates default to now). */
export function toReadingArticle(raw: unknown, now = new Date().toISOString()): ReadingArticle | null {
  if (typeof raw !== "object" || raw === null) return null;
  const value = raw as Record<string, unknown>;
  const published = typeof value.published_at === "string" && value.published_at ? value.published_at : now;
  const article = {
    ...value,
    published_at: published,
    // The preview has no "updated" date: the line is shown only on the live page.
    updated_at: published,
    seo: { canonical_url: typeof value.canonical_url === "string" ? value.canonical_url : "" },
    related: [],
    references: Array.isArray(value.references) ? value.references : [],
    headings: Array.isArray(value.headings) ? value.headings : [],
    tags: Array.isArray(value.tags) ? value.tags : [],
    author: typeof value.author === "string" ? value.author : "",
    // Without a topic the admin preview sends an empty one; the page expects null.
    topic: typeof value.topic === "object" && value.topic !== null && typeof (value.topic as { slug?: unknown }).slug === "string" && (value.topic as { slug: string }).slug ? value.topic : null,
  };
  return validReadingArticle(article) ? article : null;
}

