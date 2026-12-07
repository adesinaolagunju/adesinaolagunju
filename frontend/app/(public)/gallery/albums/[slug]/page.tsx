import { publicName, routeDescription } from "@/lib/seo";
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
  const { album } = result.data;
  const name = await publicName();
  const metadata = pageMetadata(album.name, `/gallery/albums/${encodeURIComponent(slug)}`, routeDescription([album.description, `Photographs in ${album.name} from ${name}.`], name));
  // The album cover is the link-preview image when there is one.
  if (!album.cover) return metadata;
  const images = [{ url: album.cover.url, width: album.cover.width, height: album.cover.height, alt: album.cover.alt }];
  return { ...metadata, openGraph: { ...metadata.openGraph, images }, twitter: { ...metadata.twitter, card: "summary_large_image", images: [album.cover.url] } };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <AlbumPage slug={(await params).slug} />;
}
