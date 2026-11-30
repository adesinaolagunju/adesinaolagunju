"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import type { GalleryPhoto } from "@/lib/public-gallery";

function media(value: string | null): string | null {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com" && !url.port &&
      !url.username && !url.password && !!process.env.NEXT_PUBLIC_MEDIA_CLOUD_NAME &&
      url.pathname.startsWith(`/${process.env.NEXT_PUBLIC_MEDIA_CLOUD_NAME}/image/upload/`) ? url.href : null;
  } catch { return null; }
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
        {currentUrl && <Image src={currentUrl} alt={current.alt} width={current.width} height={current.height} sizes="90vw" />}
        <h2>{current.title}</h2><p>{current.caption}</p><Link className="ds-link" href={`/gallery/${encodeURIComponent(current.slug)}`}>Image story and share link</Link></>}
    </dialog>
  </>;
}
