"use client";

import Image from "next/image";
import { useConfirm } from "@/components/admin/ui/confirm";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

export type MediaReference = { content_type: string; object_id: number; role: string; label: string };
export type MediaAsset = {
  id: number;
  alt: string;
  caption: string;
  credit: string;
  visibility: "public" | "private";
  upload_status: "pending" | "ready" | "failed";
  width: number;
  height: number;
  focal_x: number;
  focal_y: number;
  url: string | null;
  usage_count: number;
  revision: number;
  references?: MediaReference[];
};

async function csrfToken(): Promise<string> {
  const response = await fetch("/api/admin/csrf", { cache: "no-store" });
  if (!response.ok) throw new Error("Session unavailable.");
  const data = await response.json();
  return data.token;
}

export function safeImageUrl(value: string | null): string | null {
  if (!value || !process.env.NEXT_PUBLIC_MEDIA_CLOUD_NAME) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com" && !url.username && !url.password && !url.port &&
      url.pathname.startsWith(`/${process.env.NEXT_PUBLIC_MEDIA_CLOUD_NAME}/image/upload/`) ? value : null;
  } catch {
    return null;
  }
}

export function MediaLibrary({ onSelect, label = "Media library", dialogId }: {
  onSelect?: (asset: MediaAsset) => void;
  label?: string;
  dialogId?: string;
}) {
  const confirm = useConfirm();
  const dialog = useRef<HTMLDialogElement>(null);
  const [mounted] = useState(() => typeof document !== "undefined");
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [visibility, setVisibility] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<MediaAsset | null>(null);
  const [edit, setEdit] = useState({ alt: "", caption: "", credit: "", focal_x: 50, focal_y: 50 });
  const [saving, setSaving] = useState(false);

  useEffect(() => { return () => { if (preview) URL.revokeObjectURL(preview); }; }, [preview]);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open, mounted]);

  async function load(nextPage = 1, append = false) {
    setLoading(true);
    try {
      const query = new URLSearchParams({ visibility, search, page: String(nextPage), page_size: "24" });
      const response = await fetch(`/api/media?${query}`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const data: { results: MediaAsset[]; has_more?: boolean; page?: number } = await response.json();
      setItems((current) => append ? [...current, ...data.results] : data.results);
      setHasMore(Boolean(data.has_more));
      setPage(data.page ?? nextPage);
      setError("");
    } catch {
      setError("Unable to load the media library. Please sign in and try again.");
    } finally { setLoading(false); }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    const formElement = event.currentTarget;
    setError(""); setMessage("");
    if (!file) { setError("Choose an image."); return; }
    if (file.size > 8 * 1024 * 1024) { setError("Choose an image no larger than 8 MiB."); return; }
    const form = new FormData(formElement);
    form.set("focal_x", String(x / 100));
    form.set("focal_y", String(y / 100));
    try {
      const token = await csrfToken();
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/media");
        xhr.setRequestHeader("X-CSRF-Token", token);
        xhr.upload.onprogress = (e) => { if (e.lengthComputable) setProgress(Math.round(e.loaded / e.total * 100)); };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else {
            let text = "Upload failed. You can retry with the same image.";
            try { text = JSON.parse(xhr.responseText).error ?? text; } catch { /* use generic error */ }
            reject(new Error(text));
          }
        };
        xhr.onerror = () => reject(new Error("Upload failed. You can retry with the same image."));
        xhr.send(form);
      });
      setMessage("Upload complete."); setFile(null); setPreview(""); formElement.reset(); await load(1, false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Upload failed. Please retry."); }
    finally { setProgress(null); }
  }

  async function remove(item: MediaAsset) {
    if (!await confirm({ title: "Delete this unreferenced asset? This also removes it from Cloudinary.", confirmLabel: "Delete", destructive: true })) return;
    try {
      const token = await csrfToken();
      const response = await fetch(`/api/media/${item.id}`, { method: "DELETE", headers: { "X-CSRF-Token": token } });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error ?? "Unable to delete."); }
      await load(1, false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete."); }
  }

  async function changeVisibility(item: MediaAsset) {
    const next = item.visibility === "public" ? "private" : "public";
    const warning = next === "private"
      ? `Make this image private?\n\nEvery page that uses it (${item.usage_count} reference${item.usage_count === 1 ? "" : "s"}) will stop showing it until it is public again.`
      : "Make this image public?\n\nAnyone who has its URL will be able to see it.";
    if (!await confirm({ title: warning, confirmLabel: "Continue" })) return;
    try {
      const token = await csrfToken();
      const response = await fetch(`/api/media/${item.id}/visibility`, {
        method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
        body: JSON.stringify({ expected_revision: item.revision, visibility: next }),
      });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error ?? "Unable to change visibility."); }
      const updated = (await response.json()) as MediaAsset;
      setEditing(updated); setMessage(`Image is now ${next}.`); setError("");
      await load(1, false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to change visibility."); }
  }

  function startEdit(item: MediaAsset) {
    setEditing(item);
    setEdit({ alt: item.alt, caption: item.caption || "", credit: item.credit || "", focal_x: Math.round(item.focal_x * 100), focal_y: Math.round(item.focal_y * 100) });
    setError(""); setMessage("");
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!editing) return;
    setSaving(true); setError(""); setMessage("");
    try {
      const token = await csrfToken();
      const response = await fetch(`/api/media/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
        body: JSON.stringify({ expected_revision: editing.revision, alt: edit.alt, caption: edit.caption, credit: edit.credit, focal_x: edit.focal_x / 100, focal_y: edit.focal_y / 100 }),
      });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(data.error ?? "Unable to save details."); }
      const updated = await response.json() as MediaAsset;
      setItems((current) => current.map((item) => item.id === updated.id ? updated : item));
      setEditing(updated);
      setMessage("Media details saved.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save details."); }
    finally { setSaving(false); }
  }

  function close() {
    setOpen(false);
  }

  const labelledBy = dialogId ?? titleId;
  return (
    <>
      <button type="button" className="ds-button ds-button-secondary" aria-haspopup="dialog" onClick={() => { setOpen(true); void load(1, false); }}>{label}</button>
      {mounted && createPortal(
        <dialog ref={dialog} aria-labelledby={labelledBy} className="m-auto max-h-[90vh] w-[min(96vw,72rem)] overflow-y-auto rounded-xl bg-white p-6 text-black backdrop:bg-black/60"
          onClose={close} onCancel={(event) => { event.preventDefault(); close(); }}>
          <div className="flex items-center justify-between gap-4"><h2 id={labelledBy} className="text-xl font-semibold">{label}</h2><button type="button" onClick={close} className="rounded border px-3 py-2">Close</button></div>
          {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
          {message && <p role="status" className="mt-4 text-green-700">{message}</p>}
          <form onSubmit={upload} className="mt-6 grid gap-4 border-b pb-6 md:grid-cols-2">
            <label>Image (JPEG, PNG or WebP; up to 8 MiB)<input className="mt-1 block w-full" type="file" name="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => { const selected = event.target.files?.[0] ?? null; setFile(selected); if (preview) URL.revokeObjectURL(preview); setPreview(selected ? URL.createObjectURL(selected) : ""); }} /></label>
            <label>Alt text<input className="mt-1 block w-full rounded border p-2" name="alt" required maxLength={250} /></label>
            <label>Caption<input className="mt-1 block w-full rounded border p-2" name="caption" maxLength={500} /></label>
            <label>Credit<input className="mt-1 block w-full rounded border p-2" name="credit" maxLength={250} /></label>
            <label>Visibility<select className="mt-1 block w-full rounded border p-2" name="visibility" defaultValue="public"><option value="public">Public</option><option value="private">Private</option></select><span className="mt-1 block text-sm">Public images are readable by anyone with their URL. Private images are only used on the site when you choose them; you can change this later from the details panel.</span></label>
            <div><label>Focal point horizontal<input className="block w-full" type="range" min="0" max="100" value={x} onChange={(event) => setX(Number(event.target.value))} /></label><label>Focal point vertical<input className="block w-full" type="range" min="0" max="100" value={y} onChange={(event) => setY(Number(event.target.value))} /></label></div>
            {preview && <div className="relative h-48 overflow-hidden rounded border"><Image src={preview} alt="Selected image crop preview" fill unoptimized sizes="(min-width: 768px) 40vw, 90vw" style={{ objectFit: "cover", objectPosition: `${x}% ${y}%` }} /></div>}
            <div className="self-end"><button disabled={progress !== null} className="rounded bg-black px-4 py-2 text-white disabled:opacity-50">{progress === null ? "Upload or retry" : `Uploading ${progress}%`}</button>{progress !== null && <progress className="mt-2 block w-full" value={progress} max={100}>{progress}%</progress>}</div>
          </form>

          <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
            <div>
              <div className="flex flex-wrap gap-3"><input aria-label="Search alt text" className="rounded border p-2" placeholder="Search alt text" value={search} onChange={(event) => setSearch(event.target.value)} /><select aria-label="Filter by visibility" className="rounded border p-2" value={visibility} onChange={(event) => setVisibility(event.target.value)}><option value="">All visibility</option><option value="public">Public</option><option value="private">Private</option></select><button type="button" onClick={() => void load(1, false)} className="ds-button ds-button-secondary">Apply filters</button></div>
              {items.length === 0 && !loading ? <p className="mt-5">No assets found.</p> : <ul className="mt-5 grid gap-4 sm:grid-cols-2">{items.map((item) => {
                const url = safeImageUrl(item.url);
                const selected = editing?.id === item.id;
                return <li key={item.id} className={`rounded border p-3 ${selected ? "ring-2 ring-black" : ""}`}>
                  {url ? <div className="relative h-36"><Image src={url} alt={item.alt} fill sizes="(min-width: 1024px) 20vw, (min-width: 640px) 40vw, 90vw" style={{ objectFit: "cover", objectPosition: `${item.focal_x * 100}% ${item.focal_y * 100}%` }} /></div> : <p className="text-sm">Private or image preview unavailable.</p>}
                  <p className="mt-2 break-words font-medium">{item.alt}</p>
                  <p className="text-sm">{item.visibility} · {item.upload_status} · {item.usage_count} references</p>
                  <div className="mt-3 flex flex-wrap gap-2">{onSelect && item.upload_status === "ready" && <button type="button" onClick={() => { onSelect(item); close(); }} className="rounded border px-3 py-1">Select</button>}<button type="button" onClick={() => startEdit(item)} className="rounded border px-3 py-1">Edit details</button><button type="button" disabled={item.usage_count > 0} onClick={() => void remove(item)} className="rounded border px-3 py-1 disabled:opacity-40">Delete</button></div>
                </li>;
              })}</ul>}
              {hasMore && <div className="mt-4"><button type="button" className="ds-button ds-button-secondary" disabled={loading} onClick={() => void load(page + 1, true)}>{loading ? "Loading…" : "Load more"}</button></div>}
            </div>

            <aside className="rounded border p-4">
              <h3 className="text-lg font-semibold">Edit details</h3>
              {!editing ? <p className="mt-2 text-sm">Select an asset and choose “Edit details”.</p> : <form onSubmit={saveEdit} className="mt-3 grid gap-3">
                <p className="text-sm break-words"><strong>{editing.alt}</strong><br />{editing.visibility} · revision {editing.revision}</p>
                <div className="rounded border p-3 text-sm"><p className="font-medium">{editing.visibility === "public" ? "Public" : "Private"}</p>
                  <p className="mt-1">{editing.visibility === "public" ? "Anyone with the URL can see this image." : "Only the site can use this image; it is not publicly readable."}</p>
                  <button type="button" className="mt-2 rounded border px-3 py-1" onClick={() => void changeVisibility(editing)}>{editing.visibility === "public" ? "Make private…" : "Make public…"}</button></div>
                <label className="text-sm">Alt text<input className="mt-1 block w-full rounded border p-2" required maxLength={250} value={edit.alt} onChange={(e) => setEdit({ ...edit, alt: e.target.value })} /></label>
                <label className="text-sm">Caption<input className="mt-1 block w-full rounded border p-2" maxLength={500} value={edit.caption} onChange={(e) => setEdit({ ...edit, caption: e.target.value })} /></label>
                <label className="text-sm">Credit<input className="mt-1 block w-full rounded border p-2" maxLength={250} value={edit.credit} onChange={(e) => setEdit({ ...edit, credit: e.target.value })} /></label>
                <label className="text-sm">Focal point horizontal<input className="block w-full" type="range" min="0" max="100" value={edit.focal_x} onChange={(e) => setEdit({ ...edit, focal_x: Number(e.target.value) })} /></label>
                <label className="text-sm">Focal point vertical<input className="block w-full" type="range" min="0" max="100" value={edit.focal_y} onChange={(e) => setEdit({ ...edit, focal_y: Number(e.target.value) })} /></label>
                <div className="text-sm"><p className="font-medium">{editing.usage_count} references</p>{editing.references?.length ? <ul className="mt-1 list-disc pl-5">{editing.references.map((ref, i) => {
                  const href = ref.content_type === 'core.siteprofile' ? "/admin/profile" : ref.content_type === 'core.sociallink' ? null : ref.content_type === 'core.identitysection' ? null : null;
                  return <li key={`${ref.content_type}-${ref.object_id}-${ref.role}-${i}`} className="break-words">{href ? <a className="underline" href={href}>{ref.label}</a> : ref.label}</li>;
                })}</ul> : <p className="mt-1">No references reported.</p>}</div>
                <div className="flex gap-2"><button type="submit" disabled={saving} className="rounded bg-black px-3 py-2 text-white disabled:opacity-50">{saving ? "Saving…" : "Save details"}</button><button type="button" className="rounded border px-3 py-2" onClick={() => setEditing(null)}>Cancel</button></div>
              </form>}
            </aside>
          </div>
        </dialog>,
        document.body,
      )}
    </>
  );
}
