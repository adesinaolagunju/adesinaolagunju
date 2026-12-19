"use client";

import Image from "next/image";
import { textFromFileName } from "@/lib/image-upload";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { DateWithPrecision, Select, TextArea, TextField, type DateValue } from "@/components/admin/ui/fields";
import { BusyButton } from "@/components/admin/ui/busy-button";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { MoreOptions } from "@/components/admin/ui/more-options";
import { useStudioToast } from "@/components/admin/studio-shell";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import { DropZone, PeopleNotice, ReviewCard, acceptFiles } from "@/components/admin/photos/upload-parts";
import { safeImageUrl, type MediaAsset } from "@/components/admin/media-library";
import { StudioError, studioRequest } from "@/lib/studio-client";
import { photoBaseText, photoSlug, truncateAtWord } from "@/lib/gallery-slug";
import { slugify } from "@/lib/slug";

export type Entry = {
  id: number; profile: number; asset: number; album: number | null; title: string; slug: string; alt: string; caption: string;
  story: string; location: string; credit: string; status: string; revision: number;
  date_precision: string; date_year: number | null; date_month: number | null; date_day: number | null;
};
export type Album = { id: number; name: string; slug: string; status: string; revision: number; description: string; cover?: number | null; position?: number };

type Draft = { key: string; file: File; alt: string; altError?: string; caption: string; location: string; album: number | null; date: DateValue; story: string; error?: string };

const EMPTY_DATE: DateValue = { precision: "", year: null, month: null, day: null };

function dateFields(value: DateValue) {
  return { date_precision: value.precision, date_year: value.year, date_month: value.month, date_day: value.day };
}
function dateFrom(entry: Entry): DateValue {
  return { precision: (entry.date_precision || "") as DateValue["precision"], year: entry.date_year, month: entry.date_month, day: entry.date_day };
}

export function PhotosTab() {
  return <ConfirmProvider><PhotosBody /></ConfirmProvider>;
}

function PhotosBody() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const [profile, setProfile] = useState<number | null>(null);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [media, setMedia] = useState<Map<number, MediaAsset>>(new Map());
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [open, setOpen] = useState<Entry | null>(null);
  // One action runs at a time; `pending` names it so only its button shows progress.
  const [pending, setPending] = useState<string | null>(null);
  const busy = pending !== null;
  const setBusy = (value: boolean, key = "work") => setPending(value ? key : null);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState<unknown>(null);
  const [moveTo, setMoveTo] = useState("");
  const [newAlbum, setNewAlbum] = useState("");

  const load = useCallback(async () => {
    try {
      const [profiles, list, albumList, index] = await Promise.all([
        studioRequest<{ results: { id: number }[] }>("/api/studio/profiles"),
        studioRequest<{ results: Entry[] }>("/api/studio/gallery-entries"),
        studioRequest<{ results: Album[] }>("/api/studio/gallery-albums"),
        loadMediaIndex(),
      ]);
      setProfile(profiles.results[0]?.id ?? null);
      setEntries(list.results);
      setAlbums(albumList.results);
      setMedia(index);
      setError("");
    } catch { setError("Unable to load photos. Check your connection and retry."); }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const albumName = useMemo(() => new Map(albums.map((album) => [album.id, album.name])), [albums]);

  function addFiles(files: File[]) {
    const { accepted, rejected } = acceptFiles(files);
    if (rejected.length) setError(rejected.join(" "));
    setDrafts((current) => [...current, ...accepted.map((file) => ({
      key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`, file, alt: textFromFileName(file.name), caption: "", location: "", album: null, date: EMPTY_DATE, story: "",
    }))]);
  }
  function patch(key: string, change: Partial<Draft>) {
    setDrafts((current) => current.map((item) => (item.key === key ? { ...item, ...change } : item)));
  }

  async function csrf(): Promise<string> {
    const response = await fetch("/api/admin/csrf", { cache: "no-store" });
    return (await response.json()).token as string;
  }

  /** Creates one gallery entry per photo, each with its own fields. "Publish all" then publishes the batch. */
  async function saveAll(publish: boolean) {
    const missing = drafts.filter((draft) => !draft.alt.trim());
    if (missing.length) {
      setDrafts((current) => current.map((draft) => (missing.some((item) => item.key === draft.key) ? { ...draft, altError: "Alt text is required. Describe what is in the photo." } : draft)));
      setError(`${missing.length} photo${missing.length === 1 ? " is" : "s are"} missing alt text.`);
      return;
    }
    if (!profile) { setError("Create your profile first."); return; }
    if (publish && !(await confirm({ title: `Publish ${drafts.length} photo${drafts.length === 1 ? "" : "s"}?`, description: "Public photos become visible on your gallery straight away.", confirmLabel: "Publish all" }))) return;
    setBusy(true, publish ? "publish-all" : "drafts-all"); setError("");
    const created: Entry[] = [];
    // Slugs are unique among the photos already here and the ones made in this batch.
    const taken = new Set(entries?.map((entry) => entry.slug) ?? []);
    for (const draft of drafts) {
      try {
        // A fresh token per upload: the server rejects a reused one.
        const token = await csrf();
        const body = new FormData();
        body.set("file", draft.file);
        body.set("alt", draft.alt.trim());
        body.set("caption", draft.caption);
        body.set("visibility", "public");
        const uploaded = await fetch("/api/media", { method: "POST", headers: { "X-CSRF-Token": token }, body });
        const answer = await uploaded.json().catch(() => ({}));
        // The same image is already in the media library (e.g. an earlier attempt): reuse it instead of failing.
        const asset = (uploaded.status === 409 && answer?.existing ? answer.existing : answer) as MediaAsset;
        if (!uploaded.ok && !(uploaded.status === 409 && answer?.existing)) throw new Error(answer?.error ?? "Upload failed. Retry this photo.");
        const base = photoBaseText(draft.caption, draft.alt.trim());
        const title = truncateAtWord(base, 120);
        const slug = photoSlug(base, taken);
        taken.add(slug);
        const entry = await studioRequest<Entry>("/api/studio/gallery-entries", "POST", {
          profile, asset: asset.id, title, slug,
          alt: draft.alt.trim(), caption: draft.caption, story: draft.story, location: draft.location, album: draft.album, status: "draft",
          ...dateFields(draft.date),
        });
        created.push(entry);
        setDrafts((current) => current.filter((item) => item.key !== draft.key));
      } catch (reason) {
        patch(draft.key, { error: reason instanceof Error ? reason.message : "This photo could not be saved." });
      }
    }
    try {
      if (publish && created.length) {
        await studioRequest("/api/studio/gallery-publish", "POST", { confirm: true, items: created.map((entry) => ({ id: entry.id, expected_revision: entry.revision })) });
      }
      toast(publish ? `${created.length} photo${created.length === 1 ? "" : "s"} published.` : `${created.length} saved as draft${created.length === 1 ? "" : "s"}.`);
    } catch { setError("Saved, but the publish step failed. Select the photos and publish them from the grid."); }
    setBusy(false);
    await load();
  }

  async function createAlbum(draftKey: string | null) {
    const name = newAlbum.trim();
    if (!name || !profile) return;
    setBusy(true, "create-album");
    try {
      const album = await studioRequest<Album>("/api/studio/gallery-albums", "POST", { profile, name, slug: slugify(name), description: "", status: "published", position: albums.length });
      setAlbums((current) => [...current, album]);
      setNewAlbum("");
      if (draftKey) patch(draftKey, { album: album.id });
      else setMoveTo(String(album.id));
    } catch (reason) {
      setError(reason instanceof StudioError && reason.fields?.slug ? "An album with a similar name exists. Choose another name." : "Unable to create this album.");
    } finally { setBusy(false); }
  }

  async function bulk(change: "publish" | "unpublish" | "delete" | "move") {
    const ids = selected;
    if (!ids.length) return;
    const items = (entries ?? []).filter((entry) => ids.includes(entry.id));
    if (change === "publish" && !(await confirm({ title: `Publish ${ids.length} photo${ids.length === 1 ? "" : "s"}?`, confirmLabel: "Publish" }))) return;
    if (change === "unpublish" && !(await confirm({ title: `Unpublish ${ids.length} photo${ids.length === 1 ? "" : "s"}?`, description: "They are removed from the public gallery and kept as drafts.", confirmLabel: "Unpublish", destructive: true }))) return;
    if (change === "delete" && !(await confirm({ title: `Delete ${ids.length} photo${ids.length === 1 ? "" : "s"}?`, description: "The photo entries are removed. The images stay in the media library.", confirmLabel: "Delete photos", destructive: true }))) return;
    setBusy(true, `bulk-${change}`); setError("");
    try {
      if (change === "publish") await studioRequest("/api/studio/gallery-publish", "POST", { confirm: true, items: items.map((entry) => ({ id: entry.id, expected_revision: entry.revision })) });
      for (const entry of items) {
        if (change === "unpublish") await studioRequest(`/api/studio/gallery-entries/${entry.id}`, "PATCH", { expected_revision: entry.revision, status: "draft" });
        if (change === "move") await studioRequest(`/api/studio/gallery-entries/${entry.id}`, "PATCH", { expected_revision: entry.revision, album: moveTo ? Number(moveTo) : null });
        if (change === "delete") await studioRequest(`/api/studio/gallery-entries/${entry.id}`, "DELETE", { expected_revision: entry.revision, permanent: true, confirm: true });
      }
      setSelected([]);
      toast("Done.");
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setConflict(items);
      else setError("Some photos could not be changed. Reload and try again.");
    }
    setBusy(false);
    await load();
  }

  async function saveOpen(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!open) return;
    const data = new FormData(event.currentTarget);
    const alt = String(data.get("alt") ?? "").trim();
    if (!alt) { setError("Alt text is required. Describe what is in the photo."); return; }
    setBusy(true, "save-photo");
    try {
      await studioRequest<Entry>(`/api/studio/gallery-entries/${open.id}`, "PATCH", {
        expected_revision: open.revision, alt, caption: String(data.get("caption") ?? ""), location: String(data.get("location") ?? ""),
        story: String(data.get("story") ?? ""), album: data.get("album") ? Number(data.get("album")) : null,
        ...dateFields(dateFrom(open)),
      });
      setOpen(null);
      setError("");
      toast("Photo saved.");
      await load();
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setConflict(open);
      else setError(reason instanceof Error ? reason.message : "Unable to save this photo.");
    }
    setBusy(false);
  }

  async function removeOpen() {
    if (!open) return;
    if (!(await confirm({ title: "Delete this photo?", description: "The entry is removed. The image stays in the media library.", confirmLabel: "Delete photo", destructive: true }))) return;
    setBusy(true, "delete-photo");
    try {
      await studioRequest(`/api/studio/gallery-entries/${open.id}`, "DELETE", { expected_revision: open.revision, permanent: true, confirm: true });
      setOpen(null);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete this photo."); }
    finally { setBusy(false); }
  }

  if (entries === null) return <p role="status" className="ds-muted">{error || "Loading photos…"}</p>;
  return <div className="grid gap-8">
    {error && !open && <p role="alert" className="ds-card text-sm">{error}</p>}

    <section aria-labelledby="gallery-upload" className="grid gap-4">
      <h2 id="gallery-upload" className="text-xl font-semibold">Add photos</h2>
      <DropZone disabled={busy} onFiles={addFiles} />
      <PeopleNotice />
      {drafts.length > 0 && <div className="grid gap-4">
        <p className="text-sm">{drafts.length} photo{drafts.length === 1 ? "" : "s"} to review. Each one needs its own alt text.</p>
        {drafts.length > 1 && <BatchDefaults albums={albums} disabled={busy}
          onApply={(change) => setDrafts((current) => current.map((draft) => ({ ...draft, ...change })))} />}
        {drafts.map((draft, index) => <ReviewCard key={draft.key} index={index} file={draft.file} error={draft.error} onRemove={() => setDrafts((current) => current.filter((item) => item.key !== draft.key))}
          more={<>
            <TextArea label="Story" hint="Optional. The longer story behind the photo." value={draft.story} onChange={(event) => patch(draft.key, { story: event.target.value })} />
          </>}>
          <TextField label="Alt text" required maxLength={250} value={draft.alt} error={draft.altError}
            hint="Describe what is in the photo. This helps Google Images and screen readers."
            onChange={(event) => patch(draft.key, { alt: event.target.value, altError: undefined })} />
          <TextField label="Caption" maxLength={500} value={draft.caption} onChange={(event) => patch(draft.key, { caption: event.target.value })} />
          <DateWithPrecision label="Date taken" value={draft.date} onChange={(value) => patch(draft.key, { date: value })} />
          <TextField label="Location" maxLength={250} value={draft.location} onChange={(event) => patch(draft.key, { location: event.target.value })} />
          <div className="grid gap-2">
            <Select label="Album" value={draft.album ?? ""} onChange={(event) => patch(draft.key, { album: event.target.value ? Number(event.target.value) : null })}>
              <option value="">No album</option>{albums.map((album) => <option key={album.id} value={album.id}>{album.name}</option>)}</Select>
            <details><summary className="ds-link cursor-pointer text-sm">+ New album</summary>
              <div className="mt-2 flex flex-wrap items-end gap-2"><TextField label="New album name" value={newAlbum} onChange={(event) => setNewAlbum(event.target.value)} />
                <BusyButton className="ds-button ds-button-secondary" busy={pending === "create-album"} busyText="Creating…" disabled={busy} onClick={() => void createAlbum(draft.key)}>Create and select</BusyButton></div></details>
          </div>
        </ReviewCard>)}
        <div className="flex flex-wrap gap-3">
          <BusyButton className="ds-button ds-button-primary" disabled={busy} busy={pending === "publish-all"} busyText="Publishing…" onClick={() => void saveAll(true)}>Publish all</BusyButton>
          <BusyButton className="ds-button ds-button-secondary" disabled={busy} busy={pending === "drafts-all"} busyText="Saving…" onClick={() => void saveAll(false)}>Save all as drafts</BusyButton>
        </div>
      </div>}
    </section>

    <section aria-labelledby="gallery-grid" className="grid gap-4">
      <h2 id="gallery-grid" className="text-xl font-semibold">Photos</h2>
      {entries.length === 0 && <p className="ds-muted">No photos yet. Add some above.</p>}
      {selected.length > 0 && <div role="group" aria-label="Bulk actions" className="flex flex-wrap items-end gap-2">
        <span className="text-sm">{selected.length} selected</span>
        <BusyButton className="ds-button ds-button-secondary" disabled={busy} busy={pending === "bulk-publish"} busyText="Publishing…" onClick={() => void bulk("publish")}>Publish</BusyButton>
        <BusyButton className="ds-button ds-button-secondary" disabled={busy} busy={pending === "bulk-unpublish"} busyText="Unpublishing…" onClick={() => void bulk("unpublish")}>Unpublish</BusyButton>
        <Select label="Move to album" value={moveTo} onChange={(event) => setMoveTo(event.target.value)}>
          <option value="">No album</option>{albums.map((album) => <option key={album.id} value={album.id}>{album.name}</option>)}</Select>
        <BusyButton className="ds-button ds-button-secondary" disabled={busy} busy={pending === "bulk-move"} busyText="Moving…" onClick={() => void bulk("move")}>Move</BusyButton>
        <BusyButton className="ds-button studio-danger-button" disabled={busy} busy={pending === "bulk-delete"} busyText="Deleting…" onClick={() => void bulk("delete")}>Delete</BusyButton>
      </div>}
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{entries.map((entry) => {
        const asset = media.get(entry.asset);
        const url = safeImageUrl(asset?.url ?? null);
        return <li key={entry.id} className="ds-card grid gap-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selected.includes(entry.id)} aria-label={`Select ${entry.alt || entry.title}`}
            onChange={(event) => setSelected((current) => (event.target.checked ? [...current, entry.id] : current.filter((id) => id !== entry.id)))} /> Select</label>
          {url ? <Image src={url} alt={entry.alt} width={320} height={220} unoptimized className="h-44 w-full rounded object-cover" /> : <p className="ds-muted text-sm">No preview.</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="rounded-full border px-2 py-0.5">{entry.status === "published" ? "Published" : "Draft"}</span>
            <span className="ds-muted">{entry.album ? albumName.get(entry.album) : "No album"}</span>
          </div>
          <p className="text-sm break-words">{entry.alt || "No alt text yet"}</p>
          <button type="button" className="ds-button ds-button-secondary justify-self-start" onClick={() => setOpen(entry)}>Edit<span className="sr-only"> {entry.alt || entry.title}</span></button>
        </li>;
      })}</ul>
    </section>

    <FormDialog open={open !== null} title="Edit photo" error={error} onRequestClose={() => { setOpen(null); setError(""); }}>
    {open && <section aria-label="Edit photo">
      <form key={open.id} onSubmit={(event) => void saveOpen(event)} className="flex flex-col gap-4">
        <TextField name="alt" label="Alt text" required maxLength={250} defaultValue={open.alt} hint="Describe what is in the photo. This helps Google Images and screen readers." />
        <TextField name="caption" label="Caption" maxLength={500} defaultValue={open.caption} />
        <DateWithPrecision label="Date taken" value={dateFrom(open)} onChange={(value) => setOpen({ ...open, ...dateFields(value) })} />
        <TextField name="location" label="Location" maxLength={250} defaultValue={open.location} />
        <Select name="album" label="Album" defaultValue={open.album ?? ""}>
          <option value="">No album</option>{albums.map((album) => <option key={album.id} value={album.id}>{album.name}</option>)}</Select>
        <MoreOptions><TextArea name="story" label="Story" defaultValue={open.story} /></MoreOptions>
        <div className="studio-dialog-actions">
          <BusyButton className="ds-button studio-danger-button studio-dialog-start" disabled={busy} busy={pending === "delete-photo"} busyText="Deleting…" onClick={() => void removeOpen()}>Delete photo</BusyButton>
          <button type="button" className="ds-button ds-button-secondary" onClick={() => setOpen(null)} disabled={busy}>Cancel</button>
          <BusyButton type="submit" className="ds-button ds-button-primary" disabled={busy} busy={pending === "save-photo"} busyText="Saving…">Save photo</BusyButton>
        </div>
      </form>
    </section>}
    </FormDialog>

    <ConflictDialog open={conflict !== null} unsaved={conflict} onReload={() => { setConflict(null); void load(); }} onClose={() => setConflict(null)} />
  </div>;
}

/**
 * Phase R9 part 3: set the album and the location once for a whole batch, instead of on every photo. Each photo can still
 * be changed afterwards. Alt text stays per photo: every picture needs its own description.
 */
function BatchDefaults({ albums, disabled, onApply }: { albums: Album[]; disabled: boolean; onApply: (change: { album: number | null } | { location: string }) => void }) {
  const [album, setAlbum] = useState("");
  const [location, setLocation] = useState("");
  return <fieldset className="batch-defaults" disabled={disabled}>
    <legend className="ds-label">For every photo in this batch</legend>
    <div className="batch-defaults-row">
      <Select label="Album for all photos" value={album} onChange={(event) => setAlbum(event.target.value)}>
        <option value="">No album</option>{albums.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
      <button type="button" className="ds-button ds-button-secondary" onClick={() => onApply({ album: album ? Number(album) : null })}>Apply album to all</button>
    </div>
    <div className="batch-defaults-row">
      <TextField label="Location for all photos" hint="Optional. Leave out places that should stay private." maxLength={250} value={location} onChange={(event) => setLocation(event.target.value)} />
      <button type="button" className="ds-button ds-button-secondary" onClick={() => onApply({ location })}>Apply location to all</button>
    </div>
  </fieldset>;
}
