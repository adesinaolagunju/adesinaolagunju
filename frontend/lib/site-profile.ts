import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isDeferred, isRecord, type Settled } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";

const SLUG = /^[a-zA-Z0-9_-]{1,120}$/;

/** The SITE_PROFILE_SLUG override, or null when it is not set (or not a valid slug). */
export function profileOverride(env: Record<string, string | undefined> = process.env): string | null {
  const slug = (env.SITE_PROFILE_SLUG ?? "").trim();
  return SLUG.test(slug) ? slug : null;
}

/**
 * Phase R11 part 2: the profile the public site shows. SITE_PROFILE_SLUG still wins when it is set, so existing
 * deployments do not change; otherwise the primary profile chosen in Studio › Settings › Site. Same results as
 * fetchPublic: notFound when no primary profile is published, deferred during a build while the backend sleeps (it
 * throws at request time, like every other public read).
 */
export async function siteProfile(): Promise<Settled<string>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.site);
  const override = profileOverride();
  if (override) {
    cacheLife("public");
    return { ok: true, data: override };
  }
  const result = await fetchPublic("/api/v1/public/primary-profile",
    (value): value is { slug: string } => isRecord(value) && typeof value.slug === "string" && SLUG.test(value.slug));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result;
  return { ok: true, data: result.data.slug };
}
