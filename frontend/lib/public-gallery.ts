import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred, type PublicRead } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";

export type GalleryPhoto = {
  slug: string; title: string; caption: string; story: string; alt: string; url: string | null;
  width: number; height: number; location: string; credit: string; date_precision: string;
  date_year: number | null; date_month: number | null; date_day: number | null;
};
export type GalleryData = { entries: GalleryPhoto[]; categories: { slug: string; name: string }[]; albums: { slug: string; name: string }[] };

/** Gallery listing. `query` is a plain string (for example "page=2"); cache arguments must be serializable. */
export async function getGalleryList(query: string): Promise<Settled<GalleryData>> {
  "use cache: remote";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.gallery);
  const result = await fetchPublic(`/api/v1/public/gallery${query ? `?${query}` : ""}`,
    (value): value is GalleryData => isRecord(value) && Array.isArray(value.entries));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}

export async function getGalleryPhoto(slug: string): Promise<Settled<GalleryPhoto>> {
  "use cache: remote";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.gallery);
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
    cacheLife("public");
    return { ok: false, notFound: true };
  }
  const result = await fetchPublic(`/api/v1/public/gallery/${encodeURIComponent(slug)}`,
    (value): value is GalleryPhoto => isRecord(value) && typeof value.title === "string" && typeof value.slug === "string");
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}

/** Metadata variant of `getGalleryPhoto`: never throws (see `getReadingArticleMetadata`). */
export async function getGalleryPhotoMetadata(slug: string): Promise<PublicRead<GalleryPhoto>> {
  "use cache: remote";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.gallery);
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
    cacheLife("public");
    return { ok: false, notFound: true };
  }
  let result: Settled<GalleryPhoto>;
  try {
    result = await fetchPublic(`/api/v1/public/gallery/${encodeURIComponent(slug)}`,
      (value): value is GalleryPhoto => isRecord(value) && typeof value.title === "string" && typeof value.slug === "string");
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
