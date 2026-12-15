"use client";

import Image from "next/image";
import { textFromFileName } from "@/lib/image-upload";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { BusyButton, useBusyAction } from "@/components/admin/ui/busy-button";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { TextArea, TextField, Select } from "@/components/admin/ui/fields";
import { DropZone, PeopleNotice, ReviewCard, acceptFiles } from "@/components/admin/photos/upload-parts";
import { useStudioToast } from "@/components/admin/studio-shell";
import { safeImageUrl, type MediaAsset } from "@/components/admin/media-library";

type Filter = "all" | "public" | "private" | "unused";
type BatchEntry = { key: string; file: File; alt: string; caption: string; credit: string; visibility: "public" | "private"; altError?: string; error?: string };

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
  const [batch, setBatch] = useState<BatchEntry[]>([]);
  const jobs = useBusyAction();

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

  function addFiles(files: File[]) {
    const { accepted, rejected } = acceptFiles(files);
    if (rejected.length) setError(rejected.join(" "));
    if (accepted.length) setBatch((current) => [...current, ...accepted.map((file) => ({ key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`, file, alt: textFromFileName(file.name), caption: "", credit: "", visibility: "public" as const }))]);
  }
  function patch(key: string, change: Partial<BatchEntry>) {
    setBatch((current) => current.map((entry) => (entry.key === key ? { ...entry, ...change } : entry)));
  }

  /** Each file is uploaded with its own alt text, caption, credit and visibility. Alt text is required per file. */
  async function uploadBatch() {
    const missing = batch.filter((entry) => !entry.alt.trim());
    if (missing.length) {
      setBatch((current) => current.map((entry) => (missing.some((item) => item.key === entry.key) ? { ...entry, altError: "Alt text is required. Describe what is in the photo." } : entry)));
      setError(`${missing.length} photo${missing.length === 1 ? " is" : "s are"} missing alt text.`);
      return;
    }
    setUploading(true); setError("");
    let uploaded = 0;
    try {
      for (const entry of batch) {
        // A fresh token per upload: the server rejects a reused one.
        const token = await csrf();
        const body = new FormData();
        body.set("file", entry.file);
        body.set("alt", entry.alt.trim());
        body.set("caption", entry.caption);
        body.set("credit", entry.credit);
        body.set("visibility", entry.visibility);
        const response = await fetch("/api/media", { method: "POST", headers: { "X-CSRF-Token": token }, body });
        if (!response.ok) {
          const result = await response.json().catch(() => ({}));
          patch(entry.key, { error: result.error ?? "Upload failed. You can retry this photo." });
          continue;
        }
        uploaded += 1;
        setBatch((current) => current.filter((item) => item.key !== entry.key));
      }
      toast(`${uploaded} image${uploaded === 1 ? "" : "s"} uploaded.`);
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
    await jobs.run(`visibility-${item.id}`, async () => {
      try {
        const token = await csrf();
        const response = await fetch(`/api/media/${item.id}/visibility`, {
          method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
          body: JSON.stringify({ expected_revision: item.revision, visibility: next }),
        });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? "Unable to change visibility.");
        const updated = (await response.json()) as MediaAsset;
        setSelected((current) => (current?.id === updated.id ? updated : current));
        toast(`Image is now ${next}.`);
        await refresh();
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to change visibility."); }
    });
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>, item: MediaAsset) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    await jobs.run("save-details", async () => {
      try {
        const token = await csrf();
        const response = await fetch(`/api/media/${item.id}`, {
          method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
          body: JSON.stringify({ expected_revision: item.revision, alt: String(data.get("alt") ?? ""), caption: String(data.get("caption") ?? ""), credit: String(data.get("credit") ?? "") }),
        });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? "Unable to save details.");
        setSelected(null);
        toast("Details saved.");
        await refresh();
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save details."); }
    });
  }

  async function remove(item: MediaAsset) {
    if (!(await confirm({ title: "Delete this image?", description: "The image is removed from the library and from Cloudinary. This cannot be undone.", confirmLabel: "Delete image", destructive: true }))) return;
    await jobs.run("delete", async () => {
      try {
        const token = await csrf();
        const response = await fetch(`/api/media/${item.id}`, { method: "DELETE", headers: { "X-CSRF-Token": token } });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? "Unable to delete this image.");
        setSelected(null);
        toast("Image deleted.");
        await refresh();
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete this image."); }
    });
  }

  return <div className="grid gap-8">
    <header><h1 className="text-3xl font-semibold">Media</h1><p className="ds-muted mt-2">Every image on your site. Upload, describe, and choose what is public.</p></header>
    {error && !selected && <p role="alert" className="ds-card">{error}</p>}

    <section aria-labelledby="upload-heading" className="grid gap-4">
      <h2 id="upload-heading" className="text-xl font-semibold">Upload</h2>
      <DropZone disabled={uploading} onFiles={(files) => addFiles(files)} />
      <PeopleNotice />
      {batch.length > 0 && <div className="grid gap-4" aria-label="Review before upload">
        <p className="text-sm">{batch.length} photo{batch.length === 1 ? "" : "s"} to upload. Each one needs its own alt text.</p>
        {batch.map((entry, index) => <ReviewCard key={entry.key} index={index} file={entry.file} error={entry.error} onRemove={() => setBatch((current) => current.filter((item) => item.key !== entry.key))}
          more={<><TextField label="Caption" maxLength={500} value={entry.caption} onChange={(event) => patch(entry.key, { caption: event.target.value })} />
            <TextField label="Credit" maxLength={250} value={entry.credit} onChange={(event) => patch(entry.key, { credit: event.target.value })} /></>}>
          <TextField label="Alt text" required maxLength={250} value={entry.alt} error={entry.altError}
            hint="Describe what is in the photo. This helps Google Images and screen readers."
            onChange={(event) => patch(entry.key, { alt: event.target.value, altError: undefined })} />
          <Select label="Visibility" value={entry.visibility} onChange={(event) => patch(entry.key, { visibility: event.target.value as "public" | "private" })}>
            <option value="public">Public</option><option value="private">Private</option></Select>
        </ReviewCard>)}
        <div className="flex flex-wrap gap-3">
          <BusyButton className="ds-button ds-button-primary" disabled={uploading || batch.length === 0} busy={uploading} busyText="Uploading…" onClick={() => void uploadBatch()}>Upload all</BusyButton>
          <button type="button" className="ds-button ds-button-secondary" disabled={uploading} onClick={() => setBatch([])}>Clear the batch</button>
        </div>
      </div>}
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
            <BusyButton className="ds-button ds-button-secondary" busy={jobs.pending === `visibility-${item.id}`} busyText="Saving…" disabled={jobs.busy}
              onClick={() => void setVisibility(item, item.visibility === "public" ? "private" : "public")}>
              {item.visibility === "public" ? "Make private" : "Make public"}</BusyButton>
          </div>
        </li>;
      })}</ul>
    </section>

    <FormDialog open={selected !== null} title="Image details" error={error} onRequestClose={() => { setSelected(null); setError(""); }}>
    {selected && <section aria-label="Image details">
      <form key={selected.id} onSubmit={(event) => void saveDetails(event, selected)} className="flex flex-col gap-4">
        <TextField label="Alt text" name="alt" required maxLength={250} defaultValue={selected.alt} />
        <TextArea label="Caption" name="caption" maxLength={500} defaultValue={selected.caption} />
        <TextField label="Credit" name="credit" maxLength={250} defaultValue={selected.credit} />
        {selected.usage_count > 0 && <p className="ds-muted text-sm">Used in {selected.usage_count} place{selected.usage_count === 1 ? "" : "s"}; it cannot be deleted while in use.</p>}
        <div className="studio-dialog-actions">
          <BusyButton className="ds-button studio-danger-button studio-dialog-start" disabled={selected.usage_count > 0 || jobs.busy} busy={jobs.pending === "delete"} busyText="Deleting…"
            title={selected.usage_count > 0 ? "Remove this image from every place that uses it first." : undefined}
            onClick={() => void remove(selected)}>Delete image</BusyButton>
          <button type="button" className="ds-button ds-button-secondary" onClick={() => setSelected(null)} disabled={jobs.busy}>Cancel</button>
          <BusyButton type="submit" className="ds-button ds-button-primary" busy={jobs.pending === "save-details"} busyText="Saving…" disabled={jobs.busy}>Save details</BusyButton>
        </div>
      </form>
    </section>}
    </FormDialog>
  </div>;
}
