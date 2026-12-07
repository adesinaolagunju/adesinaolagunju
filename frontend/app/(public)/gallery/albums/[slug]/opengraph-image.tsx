import { ImageResponse } from "next/og";
import { OgCard, siteHost } from "@/lib/og-card";
import { getGalleryAlbumMetadata, getGalleryAlbums } from "@/lib/public-gallery";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { publicName } from "@/lib/seo";
import { staticParams } from "@/lib/static-params";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Album preview";

export async function generateStaticParams() {
  const result = await readPublicOrUnavailable(getGalleryAlbums());
  if (!result.ok) return staticParams([]);
  return staticParams(result.data.map((album) => album.slug));
}

/** The album's card when it has no cover: its name and description, on the owner's site name. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const name = await publicName();
  const result = await getGalleryAlbumMetadata(slug);
  const album = result.ok ? result.data.album : null;
  return new ImageResponse(
    <OgCard kicker="Album" title={album?.name ?? name} detail={album?.description || undefined} site={name} host={siteHost()} />,
    { ...size },
  );
}
