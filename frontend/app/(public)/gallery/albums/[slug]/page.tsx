import { AlbumPage } from "@/components/public/album-pages";
import { getGalleryAlbumMetadata, getGalleryAlbums } from "@/lib/public-gallery";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { pageMetadata } from "@/lib/seo";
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
  return pageMetadata(result.data.album.name, `/gallery/albums/${encodeURIComponent(slug)}`, result.data.album.description || undefined);
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <AlbumPage slug={(await params).slug} />;
}
