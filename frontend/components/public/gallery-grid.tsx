"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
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
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const touch = useRef(0);
  const [selected, setSelected] = useState(0);
  function move(delta: number) { setSelected((index) => (index + delta + items.length) % items.length); }
  function restoreFocus() { trigger.current?.focus(); }
  const current = items[selected];
  const currentUrl = current ? media(current.url) : null;
  return <>
    <div className="gallery-grid">{items.map((item, index) => {
      const url = media(item.url);
      return <article key={item.slug} className="gallery-tile">
        {url && <button type="button" aria-label={`Open ${item.title}`} onClick={(event) => { setSelected(index); trigger.current = event.currentTarget; dialog.current?.showModal(); }}>
          <Image src={url} alt={item.alt} width={item.width} height={item.height} sizes="(min-width: 900px) 30vw, 90vw" /></button>}
        <h2><Link className="ds-link" href={`/gallery/${encodeURIComponent(item.slug)}`}>{item.title}</Link></h2>
        {item.caption && <p>{item.caption}</p>}
      </article>;
    })}</div>
    <dialog ref={dialog} className="gallery-dialog" aria-label="Image lightbox" onClose={restoreFocus}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          event.preventDefault();
          move(event.key === "ArrowRight" ? 1 : -1);
        }
      }}
      onTouchStart={(event) => { touch.current = event.touches[0].clientX; }}
      onTouchEnd={(event) => { const distance = event.changedTouches[0].clientX - touch.current; if (Math.abs(distance) > 60) move(distance < 0 ? 1 : -1); }}>
      {current && <><div className="gallery-dialog-actions"><button type="button" onClick={() => move(-1)}>Previous</button>
        <button type="button" onClick={() => move(1)}>Next</button><button type="button" autoFocus onClick={() => dialog.current?.close()}>Close</button></div>
        {currentUrl && <figure className="gallery-dialog-figure"><Image src={currentUrl} alt={current.alt} width={current.width} height={current.height} sizes="90vw" priority /></figure>}
        <div className="gallery-dialog-text">
          <h2>{current.title}</h2>
          {current.caption && <p>{current.caption}</p>}
          <p className="gallery-meta">{[photoDateLabel(current), current.location].filter(Boolean).join(", ")}</p>
          {current.album && <p><Link className="ds-link" href={`/gallery/albums/${encodeURIComponent(current.album.slug)}`}>{current.album.name}</Link></p>}
          <p><Link className="ds-link" href={`/gallery/${encodeURIComponent(current.slug)}`}>Image story and share link</Link></p>
        </div></>}
    </dialog>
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
    <form className="gallery-filters" onSubmit={(event) => event.preventDefault()}>
      <label className="ds-label">Album<select className="ds-input" value={album} onChange={(event) => setAlbum(event.target.value)}>
        <option value="">All albums</option>{albums.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
      <label className="ds-label">Year<select className="ds-input" value={year} onChange={(event) => setYear(event.target.value)}>
        <option value="">All years</option>{years.map((value) => <option key={value} value={String(value)}>{value}</option>)}</select></label>
    </form>
    {visible.length ? <GalleryGrid items={visible} /> : <p className="mt-6">No published images match these filters.</p>}
  </>;
}
