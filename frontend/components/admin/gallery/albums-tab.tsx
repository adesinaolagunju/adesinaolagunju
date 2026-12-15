"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { Select, TextArea, TextField } from "@/components/admin/ui/fields";
import { SlugField } from "@/components/admin/ui/slug";
import { MoreOptions } from "@/components/admin/ui/more-options";
import { useStudioToast } from "@/components/admin/studio-shell";
import { StudioError, studioRequest } from "@/lib/studio-client";
import type { Album } from "@/components/admin/gallery/photos-tab";
import { ImageField } from "@/components/admin/ui/image-field";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import type { MediaAsset } from "@/components/admin/media-library";
import { BusyButton, useBusyAction } from "@/components/admin/ui/busy-button";
import { FormDialog } from "@/components/admin/ui/form-dialog";

/** Albums group photos on the public gallery. An album shows on the site only when it is published and has photos. */
export function AlbumsTab() {
  return <ConfirmProvider><AlbumsBody /></ConfirmProvider>;
}

function AlbumsBody() {
  const toast = useStudioToast();
  const confirm = useConfirm();
  const [albums, setAlbums] = useState<Album[] | null>(null);
  const [media, setMedia] = useState<Map<number, MediaAsset>>(new Map());
  const [profile, setProfile] = useState<number | null>(null);
  const [editing, setEditing] = useState<Album | "new" | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [manual, setManual] = useState(false);
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("published");
  const [position, setPosition] = useState(0);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState("");
  const [cover, setCover] = useState<MediaAsset | null>(null);
  const [coverId, setCoverId] = useState<number | null>(null);
  const jobs = useBusyAction();

  const load = useCallback(async () => {
    const [list, profiles] = await Promise.all([
      studioRequest<{ results: Album[] }>("/api/studio/gallery-albums"),
      studioRequest<{ results: { id: number }[] }>("/api/studio/profiles"),
    ]);
    setAlbums(list.results);
    setProfile(profiles.results[0]?.id ?? null);
    setMedia(await loadMediaIndex().catch(() => new Map<number, MediaAsset>()));
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  function open(item: Album | "new") {
    setEditing(item);
    setErrors({});
    setFormError("");
    if (item === "new") { setName(""); setSlug(""); setManual(false); setDescription(""); setStatus("published"); setPosition(albums?.length ?? 0); setCover(null); setCoverId(null); return; }
    setCoverId(item.cover ?? null);
    setCover(item.cover ? media.get(item.cover) ?? null : null);
    setName(item.name); setSlug(item.slug); setManual(true); setDescription(item.description); setStatus(item.status);
    setPosition((item as Album & { position?: number }).position ?? 0);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = { name, slug, description, status, position: Number(position), cover: coverId };
    await jobs.run("save", async () => {
      try {
        if (editing && editing !== "new") await studioRequest(`/api/studio/gallery-albums/${editing.id}`, "PATCH", { ...payload, expected_revision: editing.revision });
        else await studioRequest("/api/studio/gallery-albums", "POST", { ...payload, profile });
        setEditing(null);
        toast("Album saved.");
        await load();
      } catch (reason) {
        if (reason instanceof StudioError && reason.fields) setErrors(reason.fields);
        else if (reason instanceof StudioError && reason.status === 409) setFormError("This album changed in another tab. Reload and try again.");
        else setFormError("Unable to save this album.");
      }
    });
  }

  async function remove(item: Album) {
    if (!(await confirm({ title: `Delete “${item.name}”?`, description: "Photos in this album stay in the gallery and lose the album.", confirmLabel: "Delete album", destructive: true }))) return;
    await jobs.run("delete", async () => {
      try {
        await studioRequest(`/api/studio/gallery-albums/${item.id}`, "DELETE", { expected_revision: item.revision, permanent: true, confirm: true });
        setEditing(null);
        toast("Album deleted.");
        await load();
      } catch (reason) { setFormError(reason instanceof Error ? reason.message : "Unable to delete this album."); }
    });
  }

  if (albums === null) return <p role="status" className="ds-muted">Loading albums…</p>;
  return <div className="grid gap-8">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="ds-muted text-sm">Group photos into albums.</p>
      <button type="button" className="ds-button ds-button-primary" onClick={() => open("new")}>New album</button>
    </div>
    <ul className="grid gap-2">{albums.map((album) => <li key={album.id} className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" className="ds-link text-left" onClick={() => open(album)}>{album.name}</button>
      <span className="ds-muted text-sm">{album.status}</span>
    </li>)}</ul>
    <FormDialog open={editing !== null} title={editing === "new" ? "New album" : "Edit album"} onRequestClose={() => setEditing(null)}>
    {editing !== null && <form onSubmit={save} className="flex flex-col gap-4" aria-label="Album">
      {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
      <TextField label="Title" required maxLength={120} value={name} error={errors.name?.[0]} onChange={(event) => { setName(event.target.value); if (!manual) setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")); }} />
      <TextArea label="Description" value={description} error={errors.description?.[0]} onChange={(event) => setDescription(event.target.value)} />
      <MoreOptions>
        <SlugField title={name} value={slug} manual={manual} error={errors.slug?.[0]} onChange={(value, isManual) => { setSlug(value); setManual(isManual); }} />
        <TextField label="Display order" type="number" min={0} value={String(position)} onChange={(event) => setPosition(Number(event.target.value))} error={errors.position?.[0]} />
      </MoreOptions>
      <Select label="Status" value={status} onChange={(event) => setStatus(event.target.value)}>
        <option value="published">Published</option><option value="draft">Draft</option></Select>
      <ImageField id="album-cover" label="Cover image" value={cover} hint="Shown on the gallery and in link previews. Must be a public image."
        error={errors.cover?.[0]} onChange={(asset) => { setCover(asset); setCoverId(asset?.id ?? null); }} />
      <div className="studio-dialog-actions">
        {editing !== "new" && editing && <BusyButton className="ds-button studio-danger-button studio-dialog-start" busy={jobs.pending === "delete"} busyText="Deleting…" disabled={jobs.busy} onClick={() => void remove(editing)}>Delete album</BusyButton>}
        <button type="button" className="ds-button ds-button-secondary" onClick={() => setEditing(null)} disabled={jobs.busy}>Cancel</button>
        <BusyButton type="submit" className="ds-button ds-button-primary" busy={jobs.pending === "save"} busyText="Saving…" disabled={jobs.busy}>Save album</BusyButton>
      </div>
    </form>}
    </FormDialog>
  </div>;
}
