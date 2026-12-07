import { Breadcrumbs } from "@/components/public/breadcrumbs";
import { publicName, routeDescription } from "@/lib/seo";
import Image from "next/image";
import Link from "next/link";
import { safeMediaUrl, formatPartial } from "@/lib/career";
import { getGalleryList, getGalleryPhoto, getGalleryPhotoMetadata, type GalleryPhoto } from "@/lib/public-gallery";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { staticParams } from "@/lib/static-params";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { CopyLink } from "@/components/public/article-interactions";
import { JsonLd } from "@/components/public/json-ld";
import { breadcrumbNode, photoNode } from "@/lib/structured-data";
import { ownerDisplayName, structuredOrigin } from "@/lib/seo";
import { canonical, pageMetadata } from "@/lib/seo";

export const instant = false;

export async function generateStaticParams() {
  // Never throws: a failed read prebuilds nothing and the pages render on request.
  const result = await readPublicOrUnavailable(getGalleryList(""));
  if (!result.ok) return staticParams([]);
  return staticParams(result.data.entries.map((photo) => photo.slug));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) return { title: "Photo not found", robots: { index: false } };
  const result = await getGalleryPhotoMetadata(slug);
  if (!result.ok) return "unavailable" in result ? { title: "Photo" } : { title: "Photo not found", robots: { index: false } };
  const photo = result.data;
  const image = safeMediaUrl(photo.url);
  const name = await publicName();
  return { ...pageMetadata(photo.title, `/gallery/${encodeURIComponent(slug)}`, routeDescription([photo.caption, photo.story, photo.alt, `Photograph from ${name}.`], name)),
    ...(image ? { openGraph: { title: photo.title, url: canonical(`/gallery/${encodeURIComponent(slug)}`),
      images: [{ url: image, width: photo.width, height: photo.height, alt: photo.alt }] },
      twitter: { card: "summary_large_image" as const, title: photo.title, images: [image] } } : {}) };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) return <PublicNotFound parentHref="/gallery" parentLabel="Gallery" />;
  const result = await readPublicOrUnavailable(getGalleryPhoto(slug));
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/gallery" parentLabel="Gallery" />;
  const photo: GalleryPhoto = result.data;
  const url = safeMediaUrl(photo.url);
  const share = new URL(`/gallery/${encodeURIComponent(slug)}`, process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").href;
  const origin = structuredOrigin();
  const owner = await ownerDisplayName();
  const photoNodeValue = url && origin ? photoNode({
    origin, pageUrl: share, contentUrl: url, name: photo.title, caption: photo.caption || photo.alt,
    width: photo.width, height: photo.height, creditText: photo.credit || owner, ownerName: owner,
    year: photo.date_year,
  }) : null;
  const trail = origin ? breadcrumbNode([{ name: "Home", url: canonical("/") }, { name: "Gallery", url: canonical("/gallery") },
    { name: photo.title, url: share }]) : null;
  return <main id="main-content" tabIndex={-1} className="ds-container py-16">
    {trail && <JsonLd value={trail} />}
    {photoNodeValue && <JsonLd value={photoNodeValue} />}
    <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Gallery", href: "/gallery" }, { label: photo.title }]} />
    <Link className="ds-link" href="/gallery">← Gallery</Link>
    <article className="gallery-detail"><h1>{photo.title}</h1>
      {url && <figure><Image src={url} alt={photo.alt} width={photo.width} height={photo.height} sizes="90vw" priority />
        {photo.caption && <figcaption>{photo.caption}</figcaption>}</figure>}
      <p className="ds-muted">{[formatPartial(photo, "date"), photo.location].filter(Boolean).join(", ")}</p>
      {photo.credit && <p className="ds-muted text-sm">Credit: {photo.credit}</p>}
      {photo.album && <p><Link className="ds-link" href={`/gallery/albums/${encodeURIComponent(photo.album.slug)}`}>{photo.album.name}</Link></p>}
      {photo.story && <p className="gallery-story">{photo.story}</p>}<CopyLink url={share} />
    </article></main>;
}
