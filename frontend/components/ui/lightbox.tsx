"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { Dialog as Primitive, VisuallyHidden } from "radix-ui";
import { usePortalContainer } from "./portal";
import { useReturnFocus } from "./return-focus";
import { useRef, type KeyboardEvent, type ReactNode, type TouchEvent } from "react";

export type LightboxProps<T> = {
  items: T[];
  /** The item shown; the caller owns it so a grid can open the lightbox at any photo. */
  index: number;
  onIndexChange: (index: number) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The dialog's accessible name. */
  label?: string;
  /** The image (or video) for an item; usually a next/image with its alt text. */
  renderMedia: (item: T) => ReactNode;
  /** Title, caption and links under the image. */
  renderDetails?: (item: T) => ReactNode;
};

/**
 * A full-screen viewer for a set of images (Radix Dialog). Previous/Next buttons, ← → Home End keys and a swipe move
 * between items; "2 of 5" is announced politely; Escape or Close returns focus to the photo that opened it. Nothing
 * is rendered while closed, so the page carries no hidden overlay.
 */
export function Lightbox<T>({ items, index, onIndexChange, open, onOpenChange, label = "Image lightbox", renderMedia, renderDetails }: LightboxProps<T>) {
  const container = usePortalContainer();
  const close = useRef<HTMLButtonElement>(null);
  const focus = useReturnFocus((event) => { event.preventDefault(); close.current?.focus(); });
  const touchStart = useRef<number | null>(null);
  const count = items.length;
  const current = count ? items[((index % count) + count) % count] : undefined;
  const position = count ? ((index % count) + count) % count : 0;
  const move = (delta: number) => { if (count > 1) onIndexChange((position + delta + count) % count); };

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (count < 2) return;
    const keys: Record<string, () => void> = {
      ArrowRight: () => move(1), ArrowLeft: () => move(-1), Home: () => onIndexChange(0), End: () => onIndexChange(count - 1),
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }
  function onTouchStart(event: TouchEvent<HTMLDivElement>) { touchStart.current = event.touches[0]?.clientX ?? null; }
  function onTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    const end = event.changedTouches[0]?.clientX;
    if (start === null || end === undefined) return;
    const distance = end - start;
    if (Math.abs(distance) > 60) move(distance < 0 ? 1 : -1);
  }

  return <Primitive.Root open={open && Boolean(current)} onOpenChange={onOpenChange}>
    <Primitive.Portal container={container}>
      <Primitive.Overlay className="ui-lightbox-overlay" />
      <Primitive.Content className="ui-lightbox" aria-describedby={undefined} onKeyDown={onKeyDown} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
        {...focus}>
        <VisuallyHidden.Root><Primitive.Title>{label}</Primitive.Title></VisuallyHidden.Root>
        {current !== undefined && <>
          <div className="ui-lightbox-bar">
            {count > 1 && <p className="ui-lightbox-count" aria-live="polite">{position + 1} of {count}</p>}
            <div className="ui-lightbox-actions">
              {count > 1 && <>
                <button type="button" className="ui-lightbox-button" onClick={() => move(-1)}><ChevronLeft aria-hidden="true" size={18} />Previous</button>
                <button type="button" className="ui-lightbox-button" onClick={() => move(1)}>Next<ChevronRight aria-hidden="true" size={18} /></button>
              </>}
              <Primitive.Close ref={close} className="ui-lightbox-button"><X aria-hidden="true" size={18} />Close</Primitive.Close>
            </div>
          </div>
          <figure className="ui-lightbox-stage">{renderMedia(current)}</figure>
          {renderDetails && <div className="ui-lightbox-details">{renderDetails(current)}</div>}
        </>}
      </Primitive.Content>
    </Primitive.Portal>
  </Primitive.Root>;
}
