"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { MoreOptions } from "@/components/admin/ui/more-options";

export const IMAGE_TYPES = "image/jpeg,image/png,image/webp";
export const MAX_BYTES = 8 * 1024 * 1024;

/** Accepts the images that pass the type and size rules; the rest are reported, not silently dropped. */
export function acceptFiles(files: File[]): { accepted: File[]; rejected: string[] } {
  const accepted: File[] = [];
  const rejected: string[] = [];
  for (const file of files) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) rejected.push(`${file.name}: JPEG, PNG or WebP only.`);
    else if (file.size > MAX_BYTES) rejected.push(`${file.name}: larger than 8 MiB.`);
    else accepted.push(file);
  }
  return { accepted, rejected };
}

/** A drop zone with a "Choose files" button. The button is the keyboard path; dropping is the shortcut. */
export function DropZone({ onFiles, disabled = false, title = "Drop photos here" }: { onFiles: (files: File[]) => void; disabled?: boolean; title?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const id = useId();
  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setOver(false);
    if (!disabled) onFiles(Array.from(event.dataTransfer.files));
  }
  return <div role="region" aria-labelledby={`${id}-title`} onDragOver={(event) => { event.preventDefault(); setOver(true); }}
    onDragLeave={() => setOver(false)} onDrop={drop}
    className={`grid gap-3 rounded-xl border-2 border-dashed p-6 text-center ${over ? "border-[color:var(--foreground)]" : "border-[color:var(--border)]"}`}>
    <p id={`${id}-title`} className="font-medium">{title}</p>
    <p className="ds-muted text-sm">JPEG, PNG or WebP, up to 8 MiB each. Many files at once are fine.</p>
    <div><button type="button" className="ds-button ds-button-secondary" disabled={disabled} onClick={() => input.current?.click()}>Choose files</button></div>
    <input ref={input} type="file" multiple accept={IMAGE_TYPES} className="sr-only" tabIndex={-1} aria-hidden="true" disabled={disabled}
      onChange={(event) => { onFiles(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
  </div>;
}

/** One photo in the review grid: its own thumbnail, required fields, and a MoreOptions section. */
export function ReviewCard({ file, error, children, more, onRemove, index }: {
  file: File; error?: string; children: ReactNode; more?: ReactNode; onRemove: () => void; index: number;
}) {
  // A local preview of the file, released when the card leaves the batch. It is made inside the effect: made once
  // in state, React's development double mount released it on the first cleanup and the preview showed broken.
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const made = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL is an external resource tied to this effect
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  return <article aria-label={`Photo ${index + 1}: ${file.name}`} className="ds-card grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
    <div className="grid gap-2">
      {url ? <Image src={url} alt="" width={160} height={144} unoptimized className="h-36 w-full rounded object-cover" />
        : <div aria-hidden="true" className="h-36 w-full rounded bg-[color:var(--border)] opacity-30" />}
      <p className="ds-muted break-all text-xs">{file.name}</p>
      <button type="button" className="ds-link justify-self-start text-sm" onClick={onRemove}>Remove from this batch<span className="sr-only"> {file.name}</span></button>
    </div>
    <div className="grid gap-4">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {children}
      {more && <MoreOptions>{more}</MoreOptions>}
    </div>
  </article>;
}

/** The one soft reminder for photos of people. No checkbox: it is information, not a gate. */
export function PeopleNotice() {
  return <p role="note" className="ds-card text-sm">If other people are clearly visible, make sure they&apos;re happy for it to be online.</p>;
}
