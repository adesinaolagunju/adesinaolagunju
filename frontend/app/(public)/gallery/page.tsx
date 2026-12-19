import { collectionPageNode } from "@/lib/structured-data";
import { JsonLd } from "@/components/public/json-ld";
import Image from "next/image";
import Link from "next/link";
import { GalleryBrowser } from "@/components/public/gallery-grid";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { getGalleryAlbums, getGalleryList } from "@/lib/public-gallery";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { portfolioMediaUrl } from "@/lib/portfolio";
import { pageMetadata, publicName, routeDescription, canonical, ownerDisplayName, structuredOrigin } from "@/lib/seo";
import { getSiteCopy } from "@/lib/public-site";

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
  const origin = structuredOrigin();
  const owner = await ownerDisplayName();
  const collection = origin && owner ? collectionPageNode({
    origin, path: "/gallery", name: "Gallery",
    description: routeDescription(["Photographs and albums from", owner + ",", "each with its own date, place and story."], owner),
    items: data.entries.map((item) => ({ url: canonical(`/gallery/${encodeURIComponent(item.slug)}`), name: item.title })),
  }) : null;
  // The album covers come from the album list (the gallery list carries names only). A failed read shows text links.
  const albums = optionalPublic(await readPublicOrUnavailable(getGalleryAlbums())) ?? [];
  const byslug = new Map(albums.map((album) => [album.slug, album]));
  const copy = await getSiteCopy();
  return <main id="main-content" tabIndex={-1} className="flex-1">{collection && <JsonLd value={collection} />}
    <header className="r7-hero">
      <div className="ui-container r7-hero-inner">
        <h1 className="r7-title">{copy("gallery.title")}</h1>
        <p className="r7-lede">{copy("gallery.intro")}</p>
      </div>
    </header>
    <div className="ui-container r7-sheet">
    {data.albums.length > 0 && <nav aria-label="Albums" className="gallery-albums-nav"><h2 className="r7-section-title">Albums</h2>
      <ul className="gallery-albums">
        {data.albums.map((album) => {
          const detail = byslug.get(album.slug);
          const cover = detail?.cover;
          const url = portfolioMediaUrl(cover?.url);
          return <li key={album.slug}>
            <Link className="gallery-album-card" href={`/gallery/albums/${encodeURIComponent(album.slug)}`}>
              {url && cover ? <Image sizes={"(min-width: 1200px) 320px, 50vw"} src={url} alt={cover.alt} width={Math.min(cover.width, 800)} height={Math.min(cover.height, 600)}
                className="gallery-album-cover" /> : <span className="gallery-album-cover is-empty" aria-hidden="true" />}
              <span className="gallery-album-title">{album.name}</span>
              {detail && <span className="r7-meta">{detail.photo_count} {detail.photo_count === 1 ? "photo" : "photos"}</span>}
            </Link>
          </li>;
        })}
      </ul>
    </nav>}
    <div className="mt-8"><GalleryBrowser entries={data.entries} albums={data.albums} /></div>
    </div>
  </main>;
}
