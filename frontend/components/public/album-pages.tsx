import { Breadcrumbs } from "@/components/public/breadcrumbs";
import Link from "next/link";
import { GalleryGrid } from "@/components/public/gallery-grid";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { getGalleryAlbum } from "@/lib/public-gallery";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { portfolioMediaUrl } from "@/lib/portfolio";
import Image from "next/image";

/** An album with its published, public photos. */
export async function AlbumPage({ slug }: { slug: string }) {
  const result = await readPublicOrUnavailable(getGalleryAlbum(slug));
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/gallery" parentLabel="Gallery" />;
  const { album, entries } = result.data;
  const coverUrl = portfolioMediaUrl(album.cover?.url);
  return <main id="main-content" tabIndex={-1} className="ds-container py-16">
    <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Gallery", href: "/gallery" }, { label: album.name }]} />
    <Link className="ds-link" href="/gallery">← Gallery</Link>
    {coverUrl && album.cover && <Image sizes={"(min-width: 1200px) 1200px, 100vw"} src={coverUrl} alt={album.cover.alt} width={Math.min(album.cover.width, 1600)}
      height={Math.min(album.cover.height, 1000)} className="portfolio-image mt-6" priority />}
    <header className="mt-6">
      <p className="ds-muted">Album, {album.photo_count} {album.photo_count === 1 ? "photo" : "photos"}</p>
      <h1 className="mt-3">{album.name}</h1>
      {album.description && <p className="ds-muted mt-4 max-w-3xl whitespace-pre-line">{album.description}</p>}
    </header>
    <div className="mt-10"><GalleryGrid items={entries} /></div>
  </main>;
}
