import Image from "next/image";
import Link from "next/link";
import { GalleryBrowser } from "@/components/public/gallery-grid";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { getGalleryAlbums, getGalleryList } from "@/lib/public-gallery";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { portfolioMediaUrl } from "@/lib/portfolio";
import { pageMetadata, publicName, routeDescription } from "@/lib/seo";

export const instant = false;

export async function generateMetadata() {
  const name = await publicName();
  return pageMetadata("Gallery", "/gallery", routeDescription(["Photographs and albums from", name + ",", "each with its own date, place and story."], name));
}

/** The gallery with album and year filters in the browser. No request parameters, so it prerenders. */
export default async function Page() {
  const result = await readPublicOrUnavailable(getGalleryList(""));
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const data = result.data;
  // The album covers come from the album list (the gallery list carries names only). A failed read shows text links.
  const albums = optionalPublic(await readPublicOrUnavailable(getGalleryAlbums())) ?? [];
  const byslug = new Map(albums.map((album) => [album.slug, album]));
  return <main id="main-content" tabIndex={-1} className="ds-container py-16"><h1 className="text-4xl font-semibold">Gallery</h1>
    <p className="ds-muted mt-3">Published photographs and their stories.</p>
    {data.albums.length > 0 && <nav aria-label="Albums" className="mt-6">
      <ul className="gallery-albums">
        {data.albums.map((album) => {
          const detail = byslug.get(album.slug);
          const cover = detail?.cover;
          const url = portfolioMediaUrl(cover?.url);
          return <li key={album.slug}>
            <Link className="ds-link grid gap-2" href={`/gallery/albums/${encodeURIComponent(album.slug)}`}>
              {url && cover ? <Image sizes={"(min-width: 1200px) 320px, 50vw"} src={url} alt={cover.alt} width={Math.min(cover.width, 800)} height={Math.min(cover.height, 600)}
                className="aspect-[4/3] w-full rounded object-cover" /> : null}
              <span className="gallery-album-title">{album.name}</span>
              {detail && <span className="ds-muted text-sm">{detail.photo_count} {detail.photo_count === 1 ? "photo" : "photos"}</span>}
            </Link>
          </li>;
        })}
      </ul>
    </nav>}
    <div className="mt-8"><GalleryBrowser entries={data.entries} albums={data.albums} /></div>
  </main>;
}
