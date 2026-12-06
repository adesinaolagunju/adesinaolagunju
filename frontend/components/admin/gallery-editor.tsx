"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useConfirm } from "@/components/admin/ui/confirm";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MediaLibrary } from "@/components/admin/media-library";
import { PermanentDeleteButton } from "@/components/admin/permanent-delete";
import { StatusChip } from "@/components/admin/status-chip";
import { nowLocalDateTime, toLocalDateTime } from "@/lib/dates";
import { studioRequest } from "@/lib/studio-client";

type Entry = { id: number; profile: number; asset: number; title: string; slug: string; alt: string;
  caption: string; story: string; location: string; credit: string; status: string; publish_at: string | null; revision: number;
  date_precision: string; date_year: number | null; date_month: number | null; date_day: number | null };
type Profile = { id: number; display_name: string };
type Taxonomy = { id: number; name: string; slug: string; status: string; publish_at?: string | null; revision: number };

type GalleryTab = "entries" | "albums";
const GALLERY_TABS: GalleryTab[] = ["entries", "albums"];
function parseGalleryTab(v: string | null): GalleryTab { return GALLERY_TABS.includes(v as GalleryTab) ? (v as GalleryTab) : "entries"; }

/** "Date taken" maps onto the partial-date fields (precision "day" when a full date is given). */
function takenOnFields(value: FormDataEntryValue | null) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? "").trim());
  if (!match) return { date_precision: "", date_year: null, date_month: null, date_day: null };
  return { date_precision: "day", date_year: Number(match[1]), date_month: Number(match[2]), date_day: Number(match[3]) };
}

function takenOnValue(item: { date_precision?: string; date_year?: number | null; date_month?: number | null; date_day?: number | null }): string {
  if (item.date_precision !== "day" || !item.date_year || !item.date_month || !item.date_day) return "";
  return `${item.date_year}-${String(item.date_month).padStart(2, "0")}-${String(item.date_day).padStart(2, "0")}`;
}

export function GalleryEditor() {
  const confirm = useConfirm();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = parseGalleryTab(searchParams.get("tab"));
  const kind = "albums" as const; // categories and tags were removed in phase 5a
  const [entries, setEntries] = useState<Entry[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profile, setProfile] = useState(0);
  const [asset, setAsset] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [terms, setTerms] = useState<Taxonomy[]>([]);
  const [editing, setEditing] = useState<Entry | null>(null);

  function setTab(next: GalleryTab) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }
  const load = useCallback(async () => {
    try {
      const [items, persons, taxonomy] = await Promise.all([
        studioRequest<{ results: Entry[] }>("/api/studio/gallery-entries"),
        studioRequest<{ results: Profile[] }>("/api/studio/profiles"),
        studioRequest<{ results: Taxonomy[] }>(`/api/studio/gallery-${kind}`),
      ]);
      setEntries(items.results); setProfiles(persons.results); setTerms(taxonomy.results);
      setProfile((value) => value || persons.results[0]?.id || 0); setError("");
    } catch { setError("Unable to load gallery. Check your connection and permissions."); }
  }, [kind]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
    try {
      await studioRequest("/api/studio/gallery-entries", "POST", { profile, asset, title: form.get("title"),
        slug: form.get("slug"), alt: form.get("alt"), caption: form.get("caption"), story: form.get("story"),
        credit: form.get("credit"), location: form.get("location"), ...takenOnFields(form.get("taken_on")),
        publish_at: String(form.get("publish_at") || "").trim() ? new Date(String(form.get("publish_at"))).toISOString() : null });
      element.reset(); setAsset(0); setMessage("Draft created."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save."); }
  }
  async function batch(action: "reorder" | "publish", ids: number[]) {
    if (!ids.length || (action === "publish" && !await confirm({ title: `Publish ${ids.length} selected images? Public assets become visible.`, confirmLabel: "Publish" }))) return;
    try {
      await studioRequest(`/api/studio/gallery-${action}`, "POST", { confirm: action === "publish",
        items: ids.map((id) => ({ id, expected_revision: entries.find((entry) => entry.id === id)?.revision })) });
      setSelected([]); setMessage(`${action === "publish" ? "Published" : "Reordered"}.`); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to update."); }
  }
  async function taxonomy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
    try {
      await studioRequest(`/api/studio/gallery-${kind}`, "POST", { profile, name: form.get("name"), slug: form.get("slug") });
      element.reset(); await load(); setMessage("Draft taxonomy created.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save taxonomy."); }
  }
  async function publishTerm(term: Taxonomy) {
    if (!await confirm({ title: `Publish ${term.name}?`, confirmLabel: "Publish" })) return;
    try {
      await studioRequest(`/api/studio/gallery-${kind}/${term.id}`, "PATCH", { expected_revision: term.revision,
        status: "published", publish_at: new Date().toISOString() });
      await load(); setMessage("Taxonomy published.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to publish taxonomy."); }
  }
  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return; const form = new FormData(event.currentTarget);
    try {
      await studioRequest(`/api/studio/gallery-entries/${editing.id}`, "PATCH", { expected_revision: editing.revision,
        title: form.get("title"), slug: form.get("slug"), alt: form.get("alt"), caption: form.get("caption"),
        story: form.get("story"), location: form.get("location"), credit: form.get("credit"), ...takenOnFields(form.get("taken_on")),
        publish_at: String(form.get("publish_at") || "").trim() ? new Date(String(form.get("publish_at"))).toISOString() : null });
      setEditing(null); await load(); setMessage("Entry saved.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save."); }
  }
  async function removeEntryPermanently(item: Entry) {
    try {
      await studioRequest(`/api/studio/gallery-entries/${item.id}`, "DELETE", {
        expected_revision: item.revision, permanent: true, confirm: true,
      });
      if (editing?.id === item.id) setEditing(null);
      setSelected((current) => current.filter((id) => id !== item.id));
      setMessage("Entry permanently deleted."); await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete entry permanently.");
      throw reason;
    }
  }
  async function removeTermPermanently(term: Taxonomy) {
    try {
      await studioRequest(`/api/studio/gallery-${kind}/${term.id}`, "DELETE", {
        expected_revision: term.revision, permanent: true, confirm: true,
      });
      setMessage("Taxonomy term permanently deleted."); await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete taxonomy term permanently.");
      throw reason;
    }
  }
  return <div className="space-y-7"><h1 className="text-3xl font-semibold">Gallery management</h1>
    <p className="ds-muted">Upload images in the media library, then create gallery entries. Public media URLs are accessible before publication.</p>
    {error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    <label className="ds-label">Profile<select className="ds-input" value={profile} onChange={(e) => setProfile(Number(e.target.value))}>
      <option value={0}>Choose profile</option>{profiles.map((item) => <option key={item.id} value={item.id}>{item.display_name}</option>)}</select></label>
    <div className="ds-tabs" role="tablist" aria-label="Gallery sections">
      {([{ key: "entries", label: "Entries" }, { key: "albums", label: "Albums" }] as const).map((item) =>
        <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} className="ds-tab" data-studio-navigation onClick={() => setTab(item.key)}>{item.label}</button>)}
    </div>
    {tab === "entries" ? <><section className="ds-card"><h2 className="text-xl font-semibold">Create draft</h2>
      <MediaLibrary label="Choose or upload image" onSelect={(item) => setAsset(item.id)} /><p>Selected asset: {asset || "none"}</p>
      <form onSubmit={create} className="grid gap-3 mt-4">{(["title", "slug", "alt", "caption", "location", "credit"] as const).map((name) =>
        <label key={name} className="ds-label">{name}<input name={name} className="ds-input" required={["title", "slug", "alt"].includes(name)} /></label>)}
        <label className="ds-label">Story<textarea name="story" className="ds-input" /></label>
        <label className="ds-label">Date taken (optional)<input className="ds-input" type="date" name="taken_on" /></label>
        <label className="ds-label">Schedule for later (optional)<input id="gallery-create-publish-at" className="ds-input" type="datetime-local" name="publish_at" /></label>
        <div><button type="button" className="ds-link" onClick={() => { const el = document.getElementById("gallery-create-publish-at") as HTMLInputElement | null; if (el) el.value = nowLocalDateTime(); }}>Set publish time to now</button><span className="ds-muted text-sm"> — fill with current local time, then save.</span></div>
        <button disabled={!asset || !profile} className="ds-button ds-button-primary">Create draft</button></form></section>
    <section className="ds-card"><h2 className="text-xl font-semibold">Gallery entries</h2>
      <div className="flex flex-wrap gap-3 my-4"><button type="button" className="ds-button ds-button-secondary" onClick={() => void batch("publish", selected)}>Publish selected</button>
        <button type="button" className="ds-button ds-button-secondary" onClick={() => void batch("reorder", entries.map((entry) => entry.id))}>Save displayed order</button></div>
      <ul className="grid gap-3">{entries.map((item, index) => <li key={item.id} className="ds-card">
        <label><input type="checkbox" checked={selected.includes(item.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))} /> {item.title} <StatusChip status={item.status} publishAt={item.publish_at} /></label>
        <div className="flex flex-wrap gap-3"><button type="button" className="ds-link" onClick={() => setEditing(item)}>Edit metadata</button>
          <PermanentDeleteButton itemName={item.title} onDelete={() => removeEntryPermanently(item)} />
          <button type="button" className="ds-link" disabled={index === 0} onClick={() => setEntries((old) => { const copy = [...old]; [copy[index - 1], copy[index]] = [copy[index], copy[index - 1]]; return copy; })}>Move up</button></div>
      </li>)}</ul>
    </section>
    {editing && <section className="ds-card"><h2 className="text-xl font-semibold">Edit {editing.title}</h2><form onSubmit={saveEdit} className="grid gap-3 mt-4">
      {(["title", "slug", "alt", "caption", "location", "credit"] as const).map((name) => <label key={name} className="ds-label">{name}<input className="ds-input" name={name} defaultValue={editing[name]} required={["title", "slug", "alt"].includes(name)} /></label>)}
      <label className="ds-label">Story<textarea className="ds-input" name="story" defaultValue={editing.story} /></label>
      <label className="ds-label">Date taken (optional)<input className="ds-input" type="date" name="taken_on" defaultValue={takenOnValue(editing)} /></label>
      <label className="ds-label">Schedule for later (optional)<input id="gallery-edit-publish-at" className="ds-input" type="datetime-local" name="publish_at" defaultValue={toLocalDateTime(editing.publish_at)} /></label>
      <div><button type="button" className="ds-link" onClick={() => { const el = document.getElementById("gallery-edit-publish-at") as HTMLInputElement | null; if (el) el.value = nowLocalDateTime(); }}>Set publish time to now</button><span className="ds-muted text-sm"> — fill with current local time, then save.</span></div>
      <button className="ds-button ds-button-primary">Save metadata</button><button type="button" className="ds-link" onClick={() => setEditing(null)}>Cancel</button></form></section>}</>
    : <section className="ds-card"><h2 className="text-xl font-semibold">Albums</h2><form onSubmit={taxonomy} className="grid gap-3 mt-4">
      <label className="ds-label">Name<input name="name" required className="ds-input" /></label><label className="ds-label">Slug<input name="slug" required className="ds-input" /></label>
      <button disabled={!profile} className="ds-button ds-button-secondary">Create draft term</button></form>
      <ul>{terms.map((term) => <li key={term.id}>{term.name} <StatusChip status={term.status} publishAt={term.publish_at} /> {term.status !== "published" &&
        <button type="button" className="ds-link" onClick={() => void publishTerm(term)}>Publish</button>} <PermanentDeleteButton itemName={term.name} onDelete={() => removeTermPermanently(term)} /></li>)}</ul></section>}
  </div>;
}
