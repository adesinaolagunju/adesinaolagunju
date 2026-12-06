import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred } from "@/lib/public-fetch";
import { getPublicSite } from "@/lib/public-site";
import { PUBLIC_TAGS } from "@/lib/public-tags";

export type IdentitySection = {
  kind: "chapter" | "acknowledgement" | "value" | "mission" | "vision" | "philosophy" | "milestone" | "pillar";
  slug: string; title: string; body: string; position: number;
  date_precision: "" | "year" | "month" | "day"; year: number | null; month: number | null; day: number | null;
};
export type PublicIdentity = {
  display_name: string; headline: string; bio: string;
  portrait: { url: string; alt: string; width: number; height: number } | null;
  sections: IdentitySection[];
};

/** Identity (about / profile page content). Depends on the site slug, so it also carries the site tag. */
export async function getPublicIdentity(): Promise<Settled<PublicIdentity>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.identity, PUBLIC_TAGS.site);
  const siteResult = await getPublicSite();
  if (!siteResult.ok) {
    if (isDeferred(siteResult)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
    return siteResult;
  }
  const result = await fetchPublic(`/api/v1/public/identity/${siteResult.data.slug}`, (value): value is PublicIdentity =>
    isRecord(value) && typeof value.display_name === "string" && typeof value.headline === "string" &&
    typeof value.bio === "string" && Array.isArray(value.sections));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  if (!result.ok) return result;
  const data = result.data;
  if (data.portrait) {
    try {
      const url = new URL(data.portrait.url);
      const cloud = process.env.CLOUDINARY_CLOUD_NAME;
      if (!cloud || url.protocol !== "https:" || url.hostname !== "res.cloudinary.com" ||
          !url.pathname.startsWith(`/${cloud}/image/upload/`)) data.portrait = null;
    } catch { data.portrait = null; }
  }
  return { ok: true, data };
}
