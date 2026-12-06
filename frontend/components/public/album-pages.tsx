import Link from "next/link";
import { GalleryGrid } from "@/components/public/gallery-grid";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { getGalleryAlbum } from "@/lib/public-gallery";
import { readPublicOrUnavailable } from "@/lib/public-fetch";

/** An album with its published, public photos. */
export async function AlbumPage({ slug }: { slug: string }) {
  const result = await readPublicOrUnavailable(getGalleryAlbum(slug));
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/gallery" parentLabel="Gallery" />;
  const { album, entries } = result.data;
  return <main id="main-content" tabIndex={-1} className="ds-container py-16">
    <Link className="ds-link" href="/gallery">← Gallery</Link>
    <header className="mt-6">
      <p className="ds-muted text-xs font-bold uppercase tracking-[.18em]">Album</p>
      <h1 className="mt-3 text-4xl font-semibold">{album.name}</h1>
      {album.description && <p className="ds-muted mt-4 max-w-3xl whitespace-pre-line">{album.description}</p>}
    </header>
    <div className="mt-10"><GalleryGrid items={entries} /></div>
  </main>;
}
