"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Lightbox } from "@/components/ui/lightbox";
import type { GalleryPhoto } from "@/lib/public-gallery";

function media(value: string | null): string | null {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com" && !url.port &&
      !url.username && !url.password && !!process.env.NEXT_PUBLIC_MEDIA_CLOUD_NAME &&
      url.pathname.startsWith(`/${process.env.NEXT_PUBLIC_MEDIA_CLOUD_NAME}/image/upload/`) ? url.href : null;
  } catch { return null; }
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "12 March 2026", "March 2026" or "2026", from the precision the owner gave. Empty when undated. */
export function photoDateLabel(item: GalleryPhoto): string {
  if (!item.date_year) return "";
  const month = item.date_month ? MONTHS[item.date_month - 1] : "";
  if (item.date_precision === "day" && month && item.date_day) return `${item.date_day} ${month} ${item.date_year}`;
  if (item.date_precision === "month" && month) return `${month} ${item.date_year}`;
  return String(item.date_year);
}

export function GalleryGrid({ items }: { items: GalleryPhoto[] }) {
  const [selected, setSelected] = useState(0);
  const [open, setOpen] = useState(false);
  // Only photos with a usable image open in the viewer; Previous/Next move through those.
  const viewable = useMemo(() => items.filter((item) => media(item.url)), [items]);
  return <>
    <div className="gallery-grid">{items.map((item) => {
      const url = media(item.url);
      return <article key={item.slug} className="gallery-tile">
        {url && <button type="button" aria-label={`Open ${item.title}`} onClick={() => { setSelected(viewable.indexOf(item)); setOpen(true); }}>
          <Image src={url} alt={item.alt} width={item.width} height={item.height} sizes="(min-width: 900px) 30vw, 90vw" /></button>}
        <h2><Link className="ds-link" href={`/gallery/${encodeURIComponent(item.slug)}`}>{item.title}</Link></h2>
        {item.caption && <p>{item.caption}</p>}
      </article>;
    })}</div>
    {/* The shared viewer (R3): nothing is in the page until a photo is opened. */}
    <Lightbox items={viewable} index={selected} onIndexChange={setSelected} open={open} onOpenChange={setOpen}
      renderMedia={(item) => <Image src={media(item.url) ?? ""} alt={item.alt} width={item.width} height={item.height} sizes="90vw" priority />}
      renderDetails={(item) => <>
        <h2>{item.title}</h2>
        {item.caption && <p>{item.caption}</p>}
        <p className="gallery-meta">{[photoDateLabel(item), item.location].filter(Boolean).join(", ")}</p>
        {item.album && <p><Link href={`/gallery/albums/${encodeURIComponent(item.album.slug)}`}>{item.album.name}</Link></p>}
        <p><Link href={`/gallery/${encodeURIComponent(item.slug)}`}>Image story and share link</Link></p>
      </>} />
  </>;
}

/**
 * The gallery list with album and year filters. The full set is in the server HTML; filters run in the browser
 * over the same data, so the page reads no request parameters and prerenders.
 */
export function GalleryBrowser({ entries, albums }: { entries: GalleryPhoto[]; albums: { slug: string; name: string }[] }) {
  const [album, setAlbum] = useState("");
  const [year, setYear] = useState("");
  const years = useMemo(() => [...new Set(entries.map((item) => item.date_year).filter((value): value is number => typeof value === "number"))]
    .sort((a, b) => b - a), [entries]);
  const visible = useMemo(() => entries.filter((item) =>
    (!album || item.album?.slug === album) && (!year || String(item.date_year) === year)), [entries, album, year]);
  return <>
    <div className="gallery-filters" role="group" aria-label="Filter photos">
      {albums.length > 0 && <ul className="work-chips" aria-label="Album">
        <li><button type="button" className="work-chip" aria-pressed={!album} onClick={() => setAlbum("")}>All photos</button></li>
        {albums.map((item) => <li key={item.slug}><button type="button" className="work-chip" aria-pressed={album === item.slug} onClick={() => setAlbum(item.slug)}>{item.name}</button></li>)}
      </ul>}
      {years.length > 1 && <label className="work-select gallery-year"><span>Year</span><select className="ds-input" value={year} onChange={(event) => setYear(event.target.value)}>
        <option value="">All years</option>{years.map((value) => <option key={value} value={String(value)}>{value}</option>)}</select></label>}
      <p className="r7-meta" aria-live="polite">{visible.length} {visible.length === 1 ? "photo" : "photos"}</p>
    </div>
    {visible.length ? <GalleryGrid items={visible} /> : <p className="mt-6">No published images match these filters.</p>}
  </>;
}
