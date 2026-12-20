import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { fetchPublic, isDeferred, isRecord, type Settled } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { siteProfile } from "@/lib/site-profile";

export type RecordItem = { id: string; kind: "article" | "project" | "gallery" | "topic" | "album"; title: string;
  summary: string; url: string; published: string; updated: string; image: string | null; author: string | null };
export type Discovery = { profile: { name: string; headline: string; bio: string; url: string; updated: string }; records: RecordItem[] };

/**
 * Discovery feed of public records (sitemaps, feeds, llms). Cached; throws when the backend is
 * unavailable and nothing is cached, and returns notFound when no site is published.
 */
export async function discovery(): Promise<Settled<Discovery>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.discovery);
  const site = await siteProfile();
  if (!site.ok) {
    if (isDeferred(site)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
    return site as Settled<Discovery>;
  }
  const slug = site.data;
  const result = await fetchPublic(`/api/v1/public/discovery/${encodeURIComponent(slug)}`,
    (value): value is Discovery => isRecord(value) && isRecord(value.profile) && Array.isArray(value.records));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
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
