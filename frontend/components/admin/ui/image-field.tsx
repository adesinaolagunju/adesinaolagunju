"use client";

import Image from "next/image";
import { useState, type KeyboardEvent } from "react";
import { MediaLibrary, safeImageUrl, type MediaAsset } from "@/components/admin/media-library";
import { UploadImageButton } from "@/components/admin/ui/upload-image-button";
import { TextArea, TextField } from "@/components/admin/ui/fields";

/**
 * An image field. The picker is the media library dialog (MediaLibrary); the field shows the chosen image,
 * its alt text and a clear action. Nothing is shown in the sidebar.
 */
export function ImageField({ id, label, value, onChange, hint, error }: {
  id: string; label: string; value: MediaAsset | null; onChange: (asset: MediaAsset | null) => void;
  hint?: string; error?: string;
}) {
  const url = value ? safeImageUrl(value.url) : null;
  return <div className="grid gap-2">
    <span className="ds-label" id={`${id}-label`}>{label}</span>
    {hint && !error && <p className="ds-muted text-xs" id={`${id}-hint`}>{hint}</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex flex-wrap items-center gap-4">
      {url && value ? <Image src={url} alt={value.alt} width={120} height={90} className="h-[90px] w-[120px] rounded object-cover" unoptimized />
        : <span className="ds-muted text-sm">No image chosen.</span>}
      <div className="grid gap-1">
        <div className="flex flex-wrap gap-2">
          <UploadImageButton label={value ? "Upload a different image" : "Upload image"} onUploaded={onChange}
            className={value ? "ds-button ds-button-secondary" : "ds-button ds-button-primary"} />
          <MediaLibrary label="Choose from library" dialogId={id} onSelect={(asset) => onChange(asset)} />
          {value && <button type="button" className="ds-button ds-button-secondary" onClick={() => onChange(null)}>Remove image</button>}
        </div>
      </div>
    </div>
    {value && <ImageDetails key={value.id} id={id} asset={value} />}
  </div>;
}

/**
 * Optional SEO details for the chosen image, prefilled from the upload (the file name). Each box saves to the image
 * itself when you leave it, so the text is kept whether or not the surrounding form is saved, and the same image
 * shows the same text everywhere it is used.
 */
function ImageDetails({ id, asset }: { id: string; asset: MediaAsset }) {
  const [saved, setSaved] = useState({ alt: asset.alt, caption: asset.caption ?? "", revision: asset.revision });
  const [alt, setAlt] = useState(asset.alt);
  const [caption, setCaption] = useState(asset.caption ?? "");
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const [message, setMessage] = useState("");

  async function save() {
    const nextAlt = alt.trim();
    const nextCaption = caption.trim();
    if (!nextAlt) { setAlt(saved.alt); setStatus("error"); setMessage("Alt text cannot be empty, so the previous text was kept."); return; }
    if (nextAlt === saved.alt && nextCaption === saved.caption) return;
    setStatus("saving"); setMessage("");
    try {
      const token = (await (await fetch("/api/admin/csrf", { cache: "no-store" })).json()).token as string;
      const response = await fetch(`/api/media/${asset.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
        body: JSON.stringify({ expected_revision: saved.revision, alt: nextAlt, caption: nextCaption, credit: asset.credit ?? "",
          focal_x: asset.focal_x ?? 0.5, focal_y: asset.focal_y ?? 0.5 }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof data?.error === "string" ? data.error : "Unable to save the image details.");
      setSaved({ alt: data.alt ?? nextAlt, caption: data.caption ?? nextCaption, revision: data.revision ?? saved.revision + 1 });
      setAlt(data.alt ?? nextAlt); setCaption(data.caption ?? nextCaption);
      setStatus("saved");
    } catch (reason) {
      setStatus("error"); setMessage(reason instanceof Error ? reason.message : "Unable to save the image details.");
    }
  }
  // These boxes sit inside other forms: Enter saves the detail instead of submitting the whole form.
  const enterSaves = (event: KeyboardEvent<HTMLInputElement>) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } };

  return <details className="rounded-lg border border-[color:var(--border)] px-3 py-2" open>
    <summary className="cursor-pointer text-sm font-medium">Image details for search <span className="ds-muted font-normal">(optional)</span></summary>
    <div className="mt-3 grid gap-3">
      <TextField id={`${id}-alt`} label="Alt text" maxLength={250} value={alt} onChange={(e) => { setAlt(e.target.value); setStatus(""); }}
        onBlur={() => void save()} onKeyDown={enterSaves}
        hint="Describes the image for Google and screen readers. Filled from the file name; change it if it does not fit." />
      <TextArea id={`${id}-caption`} label="Caption" maxLength={500} rows={2} value={caption} onChange={(e) => { setCaption(e.target.value); setStatus(""); }}
        onBlur={() => void save()} />
      <p role="status" aria-live="polite" className={`text-xs ${status === "error" ? "text-red-700" : "ds-muted"}`}>
        {status === "saving" ? "Saving…" : status === "saved" ? "Saved to the image." : status === "error" ? message : "Saved automatically when you leave a box."}</p>
    </div>
  </details>;
}
