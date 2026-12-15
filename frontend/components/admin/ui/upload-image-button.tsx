"use client";

import { useId, useRef, useState } from "react";
import type { MediaAsset } from "@/components/admin/media-library";
import { IMAGE_ACCEPT, uploadImage } from "@/lib/image-upload";

/**
 * Picks an image from the computer and uploads it straight away (public, alt text from the file name).
 * The new image is handed to `onUploaded`; there is no library step.
 */
export function UploadImageButton({ label = "Upload image", onUploaded, onError, className = "ds-button ds-button-primary", disabled }: {
  label?: string; onUploaded: (asset: MediaAsset) => void; onError?: (message: string) => void; className?: string; disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true); setProblem(""); onError?.("");
    try { onUploaded(await uploadImage(file)); }
    catch (reason) {
      const message = reason instanceof Error ? reason.message : "Upload failed. Please retry.";
      if (onError) onError(message); else setProblem(message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return <>
    <input ref={input} id={id} type="file" accept={IMAGE_ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true"
      onChange={(event) => void upload(event.target.files?.[0])} />
    <button type="button" className={className} disabled={disabled || busy} aria-busy={busy || undefined} onClick={() => input.current?.click()}>
      {busy ? <><span className="ds-spinner" aria-hidden="true" />Uploading…</> : label}
    </button>
    {problem && <span role="alert" className="text-sm text-red-700">{problem}</span>}
  </>;
}
