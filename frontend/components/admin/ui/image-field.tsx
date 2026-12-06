"use client";

import Image from "next/image";
import { MediaLibrary, safeImageUrl, type MediaAsset } from "@/components/admin/media-library";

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
        {value && <p className="text-sm">Alt text: {value.alt || "none"}</p>}
        <div className="flex flex-wrap gap-2">
          <MediaLibrary label={value ? "Change image" : "Choose image"} dialogId={id} onSelect={(asset) => onChange(asset)} />
          {value && <button type="button" className="ds-button ds-button-secondary" onClick={() => onChange(null)}>Remove image</button>}
        </div>
      </div>
    </div>
  </div>;
}
