import { breadcrumbNode, collectionPageNode } from "@/lib/structured-data";
import { JsonLd } from "@/components/public/json-ld";
import { publicName, routeDescription, cardImage, coverImage } from "@/lib/seo";
import { AlbumPage } from "@/components/public/album-pages";
import { getGalleryAlbum, getGalleryAlbumMetadata, getGalleryAlbums } from "@/lib/public-gallery";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { canonical, pageMetadata, structuredOrigin } from "@/lib/seo";
import { staticParams } from "@/lib/static-params";

export const instant = false;

export async function generateStaticParams() {
  // Never throws: a failed read prebuilds nothing and the pages render on request.
  const result = await readPublicOrUnavailable(getGalleryAlbums());
  if (!result.ok) return staticParams([]);
  return staticParams(result.data.map((album) => album.slug));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  // Never throws: see getReadingArticleMetadata (phase 4b).
  const result = await getGalleryAlbumMetadata(slug);
  if (!result.ok) return "unavailable" in result ? { title: "Album" } : { title: "Album not found", robots: { index: false } };
  const { album } = result.data;
  const name = await publicName();
  const path = `/gallery/albums/${encodeURIComponent(slug)}`;
  const image = album.cover ? coverImage(album.cover.url, album.cover.alt) : cardImage("albums", slug, album.name);
  return pageMetadata(album.name, path, routeDescription([album.description, `Photographs in ${album.name} from ${name}.`], name), image);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const origin = structuredOrigin();
  const result = await readPublicOrUnavailable(getGalleryAlbum(slug));
  const detail = result.ok ? result.data : null;
  const collection = origin && detail ? collectionPageNode({
    origin, path: `/gallery/albums/${encodeURIComponent(slug)}`, name: detail.album.name,
    description: detail.album.description || `Photographs in ${detail.album.name}.`,
    items: detail.entries.map((item) => ({ url: canonical(`/gallery/${encodeURIComponent(item.slug)}`), name: item.title })),
  }) : null;
  const trail = origin && detail ? breadcrumbNode([{ name: "Home", url: canonical("/") }, { name: "Gallery", url: canonical("/gallery") },
    { name: detail.album.name, url: canonical(`/gallery/albums/${encodeURIComponent(slug)}`) }]) : null;
  return <>{collection && <JsonLd value={collection} />}{trail && <JsonLd value={trail} />}<AlbumPage slug={slug} /></>;
}
