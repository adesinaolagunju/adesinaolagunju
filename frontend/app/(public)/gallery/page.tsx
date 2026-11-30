import { GalleryGrid } from "@/components/public/gallery-grid";
import { galleryFetch, type GalleryData } from "@/lib/public-gallery";
import { pageMetadata } from "@/lib/seo";
export const instant = false;

export function generateMetadata() { return pageMetadata("Gallery", "/gallery"); }

export default async function Page({ searchParams }: { searchParams: Promise<{ category?: string; album?: string; year?: string }> }) {
  const query = await searchParams;
  const params = new URLSearchParams();
  for (const key of ["category", "album", "year"] as const) if (typeof query[key] === "string") params.set(key, query[key]!.slice(0, 120));
  const data = await galleryFetch(`?${params}`) as GalleryData | null;
  return <main id="main-content" tabIndex={-1} className="ds-container py-16"><h1 className="text-4xl font-semibold">Gallery</h1>
    <p className="ds-muted mt-3">Published photographs and their stories.</p>
    {data && <><form className="gallery-filters" action="/gallery">
      <label className="ds-label">Category<select className="ds-input" name="category" defaultValue={query.category ?? ""}><option value="">All categories</option>{data.categories.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
      <label className="ds-label">Album<select className="ds-input" name="album" defaultValue={query.album ?? ""}><option value="">All albums</option>{data.albums.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
      <label className="ds-label">Year<input className="ds-input" name="year" inputMode="numeric" maxLength={4} defaultValue={query.year ?? ""} /></label><button className="ds-button ds-button-primary">Apply</button>
    </form><GalleryGrid items={data.entries} />{!data.entries.length && <p>No published images match these filters.</p>}</>}
    {!data && <p className="mt-6">No published gallery is available right now.</p>}
  </main>;
}
