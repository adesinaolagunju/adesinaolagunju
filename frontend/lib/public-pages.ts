import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isDeferred, isRecord, type Settled } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";
import { siteProfile } from "@/lib/site-profile";

export const SITE_PAGE_KINDS = ["now", "uses", "press"] as const;
export type SitePageKind = (typeof SITE_PAGE_KINDS)[number];
export type PublicSitePage = { kind: SitePageKind; title: string; intro: string; safe_html: string; meta_description: string; updated_at: string };

function validPage(value: unknown): value is PublicSitePage {
  return isRecord(value) && typeof value.title === "string" && typeof value.safe_html === "string" &&
    typeof value.updated_at === "string" && (SITE_PAGE_KINDS as readonly string[]).includes(String(value.kind));
}

/**
 * A simple page (phase R6). notFound while the owner has not switched it on. The HTML is produced by the backend's
 * Tiptap renderer, the same sanitised pipeline as articles.
 */
export async function getSitePage(kind: SitePageKind): Promise<Settled<PublicSitePage>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.site, PUBLIC_TAGS.pages);
  const site = await siteProfile();
  if (!site.ok) {
    if (isDeferred(site)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
    return site as Settled<PublicSitePage>;
  }
  const slug = site.data;
  const result = await fetchPublic(`/api/v1/public/pages/${encodeURIComponent(slug)}/${kind}`, validPage);
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}
