import Link from "next/link";
import { GalleryBrowser } from "@/components/public/gallery-grid";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { getGalleryList } from "@/lib/public-gallery";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { pageMetadata } from "@/lib/seo";

export const instant = false;

export function generateMetadata() { return pageMetadata("Gallery", "/gallery"); }

/** The gallery with album and year filters in the browser. No request parameters, so it prerenders. */
export default async function Page() {
  const result = await readPublicOrUnavailable(getGalleryList(""));
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const data = result.data;
  return <main id="main-content" tabIndex={-1} className="ds-container py-16"><h1 className="text-4xl font-semibold">Gallery</h1>
    <p className="ds-muted mt-3">Published photographs and their stories.</p>
    {data.albums.length > 0 && <nav aria-label="Albums" className="ds-muted mt-4 flex flex-wrap gap-4 text-sm">
      {data.albums.map((album) => <Link key={album.slug} className="ds-link" href={`/gallery/albums/${encodeURIComponent(album.slug)}`}>{album.name}</Link>)}
    </nav>}
    <div className="mt-8"><GalleryBrowser entries={data.entries} albums={data.albums} /></div>
  </main>;
}
