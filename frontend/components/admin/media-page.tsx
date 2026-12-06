"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { TextArea, TextField, Select } from "@/components/admin/ui/fields";
import { useStudioToast } from "@/components/admin/studio-shell";
import { safeImageUrl, type MediaAsset } from "@/components/admin/media-library";

type Filter = "all" | "public" | "private" | "unused";

async function csrf(): Promise<string> {
  const response = await fetch("/api/admin/csrf", { cache: "no-store" });
  if (!response.ok) throw new Error("Unable to prepare the request.");
  return (await response.json()).token as string;
}

async function loadAll(): Promise<MediaAsset[]> {
  const items: MediaAsset[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const response = await fetch(`/api/media?page=${page}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Unable to load the media library.");
    const data = (await response.json()) as { results: MediaAsset[]; has_more?: boolean };
    items.push(...data.results);
    if (!data.has_more) break;
  }
  return items;
}

/** The media library page: filters, upload (default Public), details, visibility and delete-when-unused. */
export function MediaPage() {
  return <ConfirmProvider><MediaLibraryPage /></ConfirmProvider>;
}

function MediaLibraryPage() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const [items, setItems] = useState<MediaAsset[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  const refresh = useCallback(async () => {
    try { setItems(await loadAll()); setError(""); }
    catch { setError("Unable to load the media library. Check your connection and retry."); }
  }, []);
  useEffect(() => { void Promise.resolve().then(refresh); }, [refresh]);

  const visible = useMemo(() => (items ?? []).filter((item) => {
    if (filter === "public") return item.visibility === "public";
    if (filter === "private") return item.visibility === "private";
    if (filter === "unused") return item.usage_count === 0;
    return true;
  }), [items, filter]);

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const files = Array.from((form.elements.namedItem("file") as HTMLInputElement).files ?? []);
    if (!files.length) { setError("Choose at least one image."); return; }
    setUploading(true); setError("");
    try {
      const token = await csrf();
      const data = new FormData(form);
      for (const file of files) {
        const body = new FormData();
        body.set("file", file);
        for (const key of ["alt", "caption", "credit", "visibility"]) body.set(key, String(data.get(key) ?? ""));
        const response = await fetch("/api/media", { method: "POST", headers: { "X-CSRF-Token": token }, body });
        if (!response.ok) {
          const result = await response.json().catch(() => ({}));
          throw new Error(result.error ?? `Upload failed for ${file.name}.`);
        }
      }
      form.reset();
      toast(`${files.length} image${files.length === 1 ? "" : "s"} uploaded.`);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Upload failed.");
    } finally { setUploading(false); }
  }

  async function setVisibility(item: MediaAsset, next: "public" | "private") {
    const ok = await confirm(next === "private"
      ? { title: "Make this image private?", description: `Every page that uses it (${item.usage_count} reference${item.usage_count === 1 ? "" : "s"}) will stop showing it until it is public again.`, confirmLabel: "Make private", destructive: true }
      : { title: "Make this image public?", description: "Anyone who has its address will be able to see it.", confirmLabel: "Make public" });
    if (!ok) return;
    try {
      const token = await csrf();
      const response = await fetch(`/api/media/${item.id}/visibility`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
        body: JSON.stringify({ expected_revision: item.revision, visibility: next }),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? "Unable to change visibility.");
      const updated = (await response.json()) as MediaAsset;
      setSelected(updated);
      toast(`Image is now ${next}.`);
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to change visibility."); }
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>, item: MediaAsset) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      const token = await csrf();
      const response = await fetch(`/api/media/${item.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
        body: JSON.stringify({ expected_revision: item.revision, alt: String(data.get("alt") ?? ""), caption: String(data.get("caption") ?? ""), credit: String(data.get("credit") ?? "") }),
      });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? "Unable to save details.");
      const updated = (await response.json()) as MediaAsset;
      setSelected(updated);
      toast("Details saved.");
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save details."); }
  }

  async function remove(item: MediaAsset) {
    if (!(await confirm({ title: "Delete this image?", description: "The image is removed from the library and from Cloudinary. This cannot be undone.", confirmLabel: "Delete image", destructive: true }))) return;
    try {
      const token = await csrf();
      const response = await fetch(`/api/media/${item.id}`, { method: "DELETE", headers: { "X-CSRF-Token": token } });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? "Unable to delete this image.");
      setSelected(null);
      toast("Image deleted.");
      await refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete this image."); }
  }

  return <div className="grid gap-8">
    <header><h1 className="text-3xl font-semibold">Media</h1><p className="ds-muted mt-2">Every image on your site. Upload, describe, and choose what is public.</p></header>
    {error && <p role="alert" className="ds-card">{error}</p>}

    <section aria-labelledby="upload-heading" className="ds-card grid gap-4">
      <h2 id="upload-heading" className="text-xl font-semibold">Upload</h2>
      <form onSubmit={upload} className="grid max-w-2xl gap-4" aria-describedby="upload-note">
        <p id="upload-note" className="ds-muted text-sm">JPEG, PNG or WebP, up to 8 MiB each. The alt text applies to every file in this upload.</p>
        <label className="ds-label">Images<input type="file" name="file" multiple accept="image/jpeg,image/png,image/webp" required className="mt-1 block" /></label>
        <TextField label="Alt text" name="alt" required maxLength={250} />
        <TextField label="Caption" name="caption" maxLength={500} />
        <TextField label="Credit" name="credit" maxLength={250} />
        <Select label="Visibility" name="visibility" defaultValue="public"><option value="public">Public</option><option value="private">Private</option></Select>
        <div><button type="submit" className="ds-button ds-button-primary" disabled={uploading}>{uploading ? "Uploading…" : "Upload"}</button></div>
      </form>
    </section>

    <section aria-labelledby="library-heading" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="library-heading" className="text-xl font-semibold">Library</h2>
        <div role="group" aria-label="Filter images" className="flex flex-wrap gap-2">
          {(["all", "public", "private", "unused"] as Filter[]).map((value) => <button key={value} type="button" aria-pressed={filter === value}
            className={filter === value ? "ds-button ds-button-primary" : "ds-button ds-button-secondary"} onClick={() => setFilter(value)}>
            {value === "all" ? "All" : value === "unused" ? "Unused" : value[0].toUpperCase() + value.slice(1)}</button>)}
        </div>
      </div>
      {items === null && <p role="status" className="ds-muted">Loading the library…</p>}
      {items !== null && visible.length === 0 && <p className="ds-muted">No images match this filter.</p>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{visible.map((item) => {
        const url = safeImageUrl(item.url);
        return <li key={item.id} className="ds-card grid gap-3">
          {url ? <Image src={url} alt={item.alt} width={320} height={220} className="h-44 w-full rounded object-cover" unoptimized /> : <p className="ds-muted text-sm">No preview.</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="font-medium">{item.visibility === "public" ? "Public" : "Private"}</span>
            <span className="ds-muted">{item.usage_count === 0 ? "Unused" : `Used ${item.usage_count}×`}</span>
          </div>
          <p className="ds-muted text-xs break-words">{item.alt || "No alt text"}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="ds-button ds-button-secondary" onClick={() => setSelected(item)}>Details<span className="sr-only"> for image {item.id}</span></button>
            <button type="button" className="ds-button ds-button-secondary" onClick={() => void setVisibility(item, item.visibility === "public" ? "private" : "public")}>
              {item.visibility === "public" ? "Make private" : "Make public"}</button>
          </div>
        </li>;
      })}</ul>
    </section>

    {selected && <section aria-labelledby="details-heading" className="ds-card grid max-w-2xl gap-4">
      <h2 id="details-heading" className="text-xl font-semibold">Image details</h2>
      <form key={selected.id} onSubmit={(event) => void saveDetails(event, selected)} className="grid gap-4">
        <TextField label="Alt text" name="alt" required maxLength={250} defaultValue={selected.alt} />
        <TextArea label="Caption" name="caption" maxLength={500} defaultValue={selected.caption} />
        <TextField label="Credit" name="credit" maxLength={250} defaultValue={selected.credit} />
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="ds-button ds-button-primary">Save details</button>
          <button type="button" className="ds-button ds-button-secondary" onClick={() => setSelected(null)}>Close</button>
          <button type="button" className="ds-button studio-danger-button" disabled={selected.usage_count > 0} title={selected.usage_count > 0 ? "Remove this image from every place that uses it first." : undefined}
            onClick={() => void remove(selected)}>Delete image</button>
        </div>
        {selected.usage_count > 0 && <p className="ds-muted text-sm">Used in {selected.usage_count} place{selected.usage_count === 1 ? "" : "s"}; it cannot be deleted while in use.</p>}
      </form>
    </section>}
  </div>;
}
