"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";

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
};

async function csrfToken(): Promise<string> {
  const response = await fetch("/api/admin/csrf", { cache: "no-store" });
  if (!response.ok) throw new Error("Session unavailable.");
  const data = await response.json();
  return data.token;
}

function safeImageUrl(value: string | null): string | null {
  if (!value || !process.env.NEXT_PUBLIC_MEDIA_CLOUD_NAME) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com" && !url.username && !url.password && !url.port &&
      url.pathname.startsWith(`/${process.env.NEXT_PUBLIC_MEDIA_CLOUD_NAME}/image/upload/`) ? value : null;
  } catch {
    return null;
  }
}

export function MediaLibrary({ onSelect, label = "Media library", dialogId = "media-library-title" }: {
  onSelect?: (asset: MediaAsset) => void;
  label?: string;
  dialogId?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [visibility, setVisibility] = useState("");
  const [search, setSearch] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    return () => { if (preview) URL.revokeObjectURL(preview); };
  }, [preview]);

  async function load() {
    try {
      const query = new URLSearchParams({ visibility, search });
      const response = await fetch(`/api/media?${query}`, { cache: "no-store" });
      if (!response.ok) throw new Error();
      const data: { results: MediaAsset[] } = await response.json();
      setItems(data.results);
    } catch {
      setError("Unable to load the media library. Please sign in and try again.");
    }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError("");
    setMessage("");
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
      setMessage("Upload complete.");
      setFile(null);
      setPreview("");
      formElement.reset();
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Upload failed. Please retry.");
    } finally {
      setProgress(null);
    }
  }

  async function remove(item: MediaAsset) {
    if (!window.confirm("Delete this unreferenced asset? This also removes it from Cloudinary.")) return;
    try {
      const token = await csrfToken();
      const response = await fetch(`/api/media/${item.id}`, { method: "DELETE", headers: { "X-CSRF-Token": token } });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? "Unable to delete.");
      }
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete.");
    }
  }

  return (
    <>
      <button type="button" className="ds-button ds-button-secondary" onClick={() => { dialog.current?.showModal(); void load(); }}>{label}</button>
      <dialog ref={dialog} aria-labelledby={dialogId} className="m-auto max-h-[90vh] w-[min(96vw,64rem)] overflow-y-auto rounded-xl bg-white p-6 text-black backdrop:bg-black/60">
        <div className="flex items-center justify-between gap-4"><h2 id={dialogId} className="text-xl font-semibold">{label}</h2><button type="button" onClick={() => dialog.current?.close()} className="rounded border px-3 py-2">Close</button></div>
        {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}
        {message && <p role="status" className="mt-4 text-green-700">{message}</p>}
        <form onSubmit={upload} className="mt-6 grid gap-4 border-b pb-6 md:grid-cols-2">
          <label>Image (JPEG, PNG or WebP; up to 8 MiB)<input className="mt-1 block w-full" type="file" name="file" accept="image/jpeg,image/png,image/webp" required onChange={(event) => { const selected = event.target.files?.[0] ?? null; setFile(selected); setPreview(selected ? URL.createObjectURL(selected) : ""); }} /></label>
          <label>Alt text<input className="mt-1 block w-full rounded border p-2" name="alt" required maxLength={250} /></label>
          <label>Caption<input className="mt-1 block w-full rounded border p-2" name="caption" maxLength={500} /></label>
          <label>Credit<input className="mt-1 block w-full rounded border p-2" name="credit" maxLength={250} /></label>
          <label>Visibility<select className="mt-1 block w-full rounded border p-2" name="visibility" defaultValue="private"><option value="private">Private</option><option value="public">Public</option></select><span className="mt-1 block text-sm">Public assets are immediately accessible by URL.</span></label>
          <div><label>Focal point horizontal<input className="block w-full" type="range" min="0" max="100" value={x} onChange={(event) => setX(Number(event.target.value))} /></label><label>Focal point vertical<input className="block w-full" type="range" min="0" max="100" value={y} onChange={(event) => setY(Number(event.target.value))} /></label></div>
          {preview && <div className="relative h-48 overflow-hidden rounded border"><Image src={preview} alt="Selected image crop preview" fill unoptimized sizes="(min-width: 768px) 40vw, 90vw" style={{ objectFit: "cover", objectPosition: `${x}% ${y}%` }} /></div>}
          <div className="self-end"><button disabled={progress !== null} className="rounded bg-black px-4 py-2 text-white disabled:opacity-50">{progress === null ? "Upload or retry" : `Uploading ${progress}%`}</button>{progress !== null && <progress className="mt-2 block w-full" value={progress} max={100}>{progress}%</progress>}</div>
        </form>
        <div className="mt-6 flex flex-wrap gap-3"><input aria-label="Search alt text" className="rounded border p-2" placeholder="Search alt text" value={search} onChange={(event) => setSearch(event.target.value)} /><select aria-label="Filter by visibility" className="rounded border p-2" value={visibility} onChange={(event) => setVisibility(event.target.value)}><option value="">All visibility</option><option value="public">Public</option><option value="private">Private</option></select><button type="button" onClick={() => void load()} className="ds-button ds-button-secondary">Apply filters</button></div>
        {items.length === 0 ? <p className="mt-5">No assets found.</p> : <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((item) => {
          const url = safeImageUrl(item.url);
          return <li key={item.id} className="rounded border p-3">
            {url ? <div className="relative h-36"><Image src={url} alt={item.alt} fill sizes="(min-width: 1024px) 20vw, (min-width: 640px) 40vw, 90vw" style={{ objectFit: "cover", objectPosition: `${item.focal_x * 100}% ${item.focal_y * 100}%` }} /></div> : <p className="text-sm">Private or image preview unavailable.</p>}
            <p className="mt-2 break-words font-medium">{item.alt}</p><p className="text-sm">{item.visibility} · {item.upload_status} · {item.usage_count} references</p>
            <div className="mt-3 flex gap-3">{onSelect && item.upload_status === "ready" && <button type="button" onClick={() => { onSelect(item); dialog.current?.close(); }} className="rounded border px-3 py-1">Select</button>}<button type="button" disabled={item.usage_count > 0} onClick={() => void remove(item)} className="rounded border px-3 py-1 disabled:opacity-40">Delete</button></div>
          </li>;
        })}</ul>}
      </dialog>
    </>
  );
}
