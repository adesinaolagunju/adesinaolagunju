import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { fetchPublic, isDeferred, isRecord, type Settled } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";

export type RecordItem = { id: string; kind: "article" | "project" | "gallery"; title: string;
  summary: string; url: string; published: string; updated: string };
export type Discovery = { profile: { name: string; headline: string; bio: string; url: string }; records: RecordItem[] };

/**
 * Discovery feed of public records (sitemaps, feeds, llms). Cached; throws when the backend is
 * unavailable and nothing is cached, and returns notFound when no site is published.
 */
export async function discovery(): Promise<Settled<Discovery>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.discovery);
  const slug = process.env.SITE_PROFILE_SLUG ?? "";
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) throw new Error("SITE_PROFILE_SLUG is not configured.");
  const result = await fetchPublic(`/api/v1/public/discovery/${encodeURIComponent(slug)}`,
    (value): value is Discovery => isRecord(value) && isRecord(value.profile) && Array.isArray(value.records));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}

/**
 * Slugs of published public records of one kind, for `generateStaticParams`. Build-time only: an
 * unavailable backend yields no slugs, so the build never fails and those pages render on request.
 */
export async function publishedSlugs(kind: "article" | "project" | "gallery"): Promise<string[]> {
  let result: Settled<Discovery>;
  try {
    result = await discovery();
  } catch {
    return [];
  }
  if (isDeferred(result) || !result.ok) return [];
  const slugs = result.data.records.filter((item) => item.kind === kind).flatMap((item) => {
    try {
      return [decodeURIComponent(new URL(item.url).pathname.split("/").filter(Boolean).pop() ?? "")];
    } catch {
      return [];
    }
  });
  return [...new Set(slugs)].filter((slug) => /^[a-zA-Z0-9_-]{1,120}$/.test(slug) || /^[a-z0-9][a-z0-9-]{0,119}$/.test(slug)).slice(0, 1000);
}

/**
 * Params for `generateStaticParams`. With Cache Components an empty list is a build error, so when
 * there are no published slugs (or the backend cannot answer) one placeholder is returned. It contains
 * a dot, which the slug validators reject, so that page answers not-found without any backend call.
 */
export async function staticSlugParams(kind: "article" | "project" | "gallery"): Promise<{ slug: string }[]> {
  const slugs = await publishedSlugs(kind);
  return (slugs.length ? slugs : [".placeholder"]).map((slug) => ({ slug }));
}

export function xml(value: unknown): string {
  return String(value ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}

export function text(value: string): string {
  return value.replace(/[\r\n]+/g, " ").replace(/[\u0000-\u001F]/g, "").trim();
}

export const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

/** Outcome of a discovery read, as a route handler needs it. */
export type DiscoveryRead = { ok: true; data: Discovery } | { ok: false; status: 404 | 503 };

/**
 * Read the cached discovery feed for a route handler. Never throws: a missing site is 404;
 * a backend that cannot answer (and nothing cached) is 503, which the handlers send with Retry-After.
 */
export async function readDiscovery(): Promise<DiscoveryRead> {
  let result: Settled<Discovery>;
  try {
    result = await discovery();
  } catch {
    // Logged without request data, credentials or content.
    console.error("public_discovery_unavailable");
    await connection(); // during `next build` this defers the route to request time instead of failing the build
    return { ok: false, status: 503 };
  }
  if (isDeferred(result)) {
    await connection(); // build only: the route is rendered at request time
    return { ok: false, status: 503 };
  }
  return result.ok ? { ok: true, data: result.data } : { ok: false, status: 404 };
}

/** Response for a failed discovery read. 503 carries Retry-After so crawlers come back later instead of dropping the URL. */
export function discoveryFailure(read: Exclude<DiscoveryRead, { ok: true }>, message: string): Response {
  const body = read.status === 404 ? "Not found" : message;
  return new Response(body, {
    status: read.status,
    headers: read.status === 503
      ? { ...headers, "Content-Type": "text/plain; charset=utf-8", "Retry-After": "600" }
      : { ...headers, "Content-Type": "text/plain; charset=utf-8" },
  });
}
