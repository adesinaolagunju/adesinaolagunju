"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Children, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "./cn";
import { IconButton } from "./icon-button";
import { scrollBehaviour } from "./motion";

/**
 * A horizontal row of slides (CSS scroll-snap). Swipe, scroll, Tab into a slide, or use the labelled Previous/Next
 * buttons; the buttons disable at the ends. It never moves by itself. Screen readers hear "carousel" with the label,
 * and each slide as "slide, 2 of 6".
 *
 * `perView` sets how many slides are visible: phones show a peek of the next one (1.15), then `md` (≥ 640px) and
 * `lg` (≥ 1024px).
 */
export function Carousel({ label, title, perView = {}, className, children }: {
  label: string; title?: ReactNode; perView?: { md?: number; lg?: number }; className?: string; children: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const slides = Children.toArray(children);

  const update = useCallback(() => {
    const element = track.current;
    if (!element) return;
    const max = element.scrollWidth - element.clientWidth;
    setEdges({ start: element.scrollLeft <= 2, end: element.scrollLeft >= max - 2 });
  }, []);
  useEffect(() => {
    const element = track.current;
    if (!element) return;
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(element);
    return () => { element.removeEventListener("scroll", update); observer?.disconnect(); };
  }, [update, slides.length]);

  function page(direction: 1 | -1) {
    const element = track.current;
    const first = element?.firstElementChild as HTMLElement | null;
    if (!element || !first) return;
    const gap = parseFloat(getComputedStyle(element).columnGap) || 0;
    element.scrollBy({ left: direction * (first.offsetWidth + gap), behavior: scrollBehaviour() });
  }

  const style = { "--per-view-md": perView.md, "--per-view-lg": perView.lg } as CSSProperties;
  const scrollable = !(edges.start && edges.end);
  return <section className={cn("ui-carousel", className)} style={style} aria-roledescription="carousel" aria-label={label}>
    <div className="ui-carousel-head">
      {title}
      {scrollable && <div className="ui-carousel-controls">
        <IconButton label="Previous slide" icon={<ChevronLeft size={20} />} onClick={() => page(-1)} disabled={edges.start} tooltip={false} />
        <IconButton label="Next slide" icon={<ChevronRight size={20} />} onClick={() => page(1)} disabled={edges.end} tooltip={false} />
      </div>}
    </div>
    {/* The track is focusable when it scrolls, so keyboard users can scroll it with the arrow keys. */}
    <div ref={track} className="ui-carousel-track" role="group" aria-label={`${label} slides`} tabIndex={scrollable ? 0 : undefined}>
      {slides.map((slide, index) => <div key={index} className="ui-carousel-slide" role="group" aria-roledescription="slide"
        aria-label={`${index + 1} of ${slides.length}`}>{slide}</div>)}
    </div>
  </section>;
}
