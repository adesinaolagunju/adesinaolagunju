import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { fetchPublic, isRecord, type Settled, isDeferred, type PublicRead } from "@/lib/public-fetch";
import { PUBLIC_TAGS } from "@/lib/public-tags";

export type GalleryPhoto = {
  slug: string; title: string; caption: string; story: string; alt: string; url: string | null;
  album: { name: string; slug: string } | null;
  width: number; height: number; location: string; credit: string; date_precision: string;
  date_year: number | null; date_month: number | null; date_day: number | null;
};
export type GalleryData = { entries: GalleryPhoto[]; albums: { slug: string; name: string }[] };

export type Album = { slug: string; name: string; description: string; position: number;
  cover: { url: string; alt: string; width: number; height: number } | null;
  /** Published photos a visitor can see in this album. */
  photo_count: number };
export type AlbumDetail = { album: Album; entries: GalleryPhoto[] };

/** Gallery listing. `query` is a plain string (for example "page=2"); cache arguments must be serializable. */
export async function getGalleryList(query: string): Promise<Settled<GalleryData>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.gallery);
  const result = await fetchPublic(`/api/v1/public/gallery${query ? `?${query}` : ""}`,
    (value): value is GalleryData => isRecord(value) && Array.isArray(value.entries));
  if (isDeferred(result)) cacheLife({ stale: 0, revalidate: 0, expire: 1 }); else cacheLife("public");
  return result;
}

export async function getGalleryPhoto(slug: string): Promise<Settled<GalleryPhoto>> {
  "use cache";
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
  "use cache";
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

/** Public albums that hold at least one public, published photo. */
export async function getGalleryAlbums(): Promise<Settled<Album[]>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.albums, PUBLIC_TAGS.gallery);
  const result = await fetchPublic("/api/v1/public/gallery/albums", (value): value is Album[] => Array.isArray(value));
  if (isDeferred(result)) {
    cacheLife({ stale: 0, revalidate: 0, expire: 1 });
    return result;
  }
  cacheLife("public");
  return result;
}

export async function getGalleryAlbum(slug: string): Promise<Settled<AlbumDetail>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.albums, PUBLIC_TAGS.gallery);
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
    cacheLife("public");
    return { ok: false, notFound: true };
  }
  const result = await fetchPublic(`/api/v1/public/gallery/albums/${encodeURIComponent(slug)}`,
    (value): value is AlbumDetail => isRecord(value) && isRecord(value.album) && Array.isArray(value.entries));
  if (isDeferred(result)) {
    cacheLife({ stale: 0, revalidate: 0, expire: 1 });
    return result;
  }
  cacheLife("public");
  return result;
}

/** Metadata variant of `getGalleryAlbum`: never throws (see `getReadingArticleMetadata`). */
export async function getGalleryAlbumMetadata(slug: string): Promise<PublicRead<AlbumDetail>> {
  "use cache";
  cacheTag(PUBLIC_TAGS.all, PUBLIC_TAGS.albums, PUBLIC_TAGS.gallery);
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
    cacheLife("public");
    return { ok: false, notFound: true };
  }
  let result: Settled<AlbumDetail>;
  try {
    result = await fetchPublic(`/api/v1/public/gallery/albums/${encodeURIComponent(slug)}`,
      (value): value is AlbumDetail => isRecord(value) && isRecord(value.album) && Array.isArray(value.entries));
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
