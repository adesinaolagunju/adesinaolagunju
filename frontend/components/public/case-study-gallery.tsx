"use client";

import Image from "next/image";
import { Expand } from "lucide-react";
import { useState } from "react";
import { Carousel, Lightbox } from "@/components/ui";

export type GalleryShot = { url: string; alt: string; width: number; height: number; caption: string; credit: string };

/**
 * Case-study screenshots (phase R7): a carousel of thumbnails; each opens the shared lightbox (keys, swipe, focus
 * return). The URLs are checked on the server before they reach this component.
 */
export function CaseStudyGallery({ title, shots }: { title: string; shots: GalleryShot[] }) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  if (!shots.length) return null;
  return <>
    <Carousel label={title} perView={{ md: 2, lg: shots.length > 2 ? 2.5 : 2 }} className="case-gallery">
      {shots.map((shot, position) => <figure key={`${shot.url}-${position}`} className="case-shot">
        <button type="button" className="case-shot-button" onClick={() => { setIndex(position); setOpen(true); }}>
          <Image src={shot.url} alt={shot.alt} width={Math.min(shot.width, 1200)} height={Math.min(shot.height, 800)}
            sizes="(min-width: 1024px) 40vw, (min-width: 640px) 50vw, 85vw" className="case-shot-image" />
          <span className="case-shot-zoom" aria-hidden="true"><Expand size={16} /></span>
          <span className="sr-only">Enlarge screenshot {position + 1}</span>
        </button>
        {(shot.caption || shot.credit) && <figcaption className="r7-meta">{[shot.caption, shot.credit].filter(Boolean).join(" · ")}</figcaption>}
      </figure>)}
    </Carousel>
    <Lightbox items={shots} index={index} onIndexChange={setIndex} open={open} onOpenChange={setOpen} label={`${title} screenshots`}
      renderMedia={(shot) => <Image src={shot.url} alt={shot.alt} width={shot.width} height={shot.height} sizes="90vw" />}
      renderDetails={(shot) => (shot.caption || shot.credit) ? <p>{[shot.caption, shot.credit].filter(Boolean).join(" · ")}</p> : null} />
  </>;
}
