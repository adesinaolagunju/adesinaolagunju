import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { safeMediaUrl, formatPartial } from "@/lib/career";
import { galleryFetch, type GalleryPhoto } from "@/lib/public-gallery";
import { CopyLink } from "@/components/public/article-interactions";
import { JsonLd } from "@/components/public/json-ld";
import { canonical, pageMetadata } from "@/lib/seo";

export const instant = false;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) return { title: "Photo not found", robots: { index: false } };
  const photo = await galleryFetch(`/${encodeURIComponent(slug)}`) as GalleryPhoto | null;
  if (!photo) return { title: "Photo not found", robots: { index: false } };
  const image = safeMediaUrl(photo.url);
  return { ...pageMetadata(photo.title, `/gallery/${encodeURIComponent(slug)}`, photo.caption || photo.story),
    ...(image ? { openGraph: { title: photo.title, url: canonical(`/gallery/${encodeURIComponent(slug)}`),
      images: [{ url: image, width: photo.width, height: photo.height, alt: photo.alt }] },
      twitter: { card: "summary_large_image" as const, title: photo.title, images: [image] } } : {}) };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) notFound();
  const photo = await galleryFetch(`/${encodeURIComponent(slug)}`) as GalleryPhoto | null;
  if (!photo) notFound();
  const url = safeMediaUrl(photo.url);
  const share = new URL(`/gallery/${encodeURIComponent(slug)}`, process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").href;
  return <main id="main-content" tabIndex={-1} className="ds-container py-16">
    <JsonLd value={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: canonical("/") },
      { "@type": "ListItem", position: 2, name: "Gallery", item: canonical("/gallery") },
      { "@type": "ListItem", position: 3, name: photo.title, item: share },
    ] }} />
    {url && <JsonLd value={{ "@context": "https://schema.org", "@type": "ImageObject",
      "@id": share, name: photo.title, contentUrl: url, description: photo.caption || photo.alt,
      width: photo.width, height: photo.height }} />}
    <Link className="ds-link" href="/gallery">← Gallery</Link>
    <article className="gallery-detail"><h1 className="text-4xl font-semibold">{photo.title}</h1>
      {url && <figure><Image src={url} alt={photo.alt} width={photo.width} height={photo.height} sizes="90vw" priority />
        {photo.caption && <figcaption>{photo.caption}</figcaption>}</figure>}
      <p className="ds-muted">{[formatPartial(photo, "date"), photo.location, photo.credit].filter(Boolean).join(" · ")}</p>
      {photo.story && <p className="gallery-story">{photo.story}</p>}<CopyLink url={share} />
    </article></main>;
}
