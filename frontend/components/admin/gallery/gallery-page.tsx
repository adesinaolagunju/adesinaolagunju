"use client";

import { useState } from "react";
import { AlbumsTab } from "@/components/admin/gallery/albums-tab";
import { PhotosTab } from "@/components/admin/gallery/photos-tab";

/** Gallery: the photos grid and the albums that group it. */
export function GalleryPage() {
  const [tab, setTab] = useState<"photos" | "albums">("photos");
  return <div className="grid gap-6">
    <header><h1 className="text-3xl font-semibold">Gallery</h1><p className="ds-muted mt-2">Photos with their own alt text, captions and albums.</p></header>
    <div role="tablist" aria-label="Gallery sections" className="flex gap-2">
      <button role="tab" type="button" aria-selected={tab === "photos"} className={tab === "photos" ? "ds-button ds-button-primary" : "ds-button ds-button-secondary"} onClick={() => setTab("photos")}>Photos</button>
      <button role="tab" type="button" aria-selected={tab === "albums"} className={tab === "albums" ? "ds-button ds-button-primary" : "ds-button ds-button-secondary"} onClick={() => setTab("albums")}>Albums</button>
    </div>
    {tab === "photos" ? <PhotosTab /> : <AlbumsTab />}
  </div>;
}
