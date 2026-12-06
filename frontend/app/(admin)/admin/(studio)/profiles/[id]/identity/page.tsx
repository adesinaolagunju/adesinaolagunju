"use client";

import { useDocumentTitle } from "@/components/shared/use-document-title";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Breadcrumbs, Card, Field } from "@/components/design-system/primitives";
import { useUnsavedChanges } from "@/components/admin/crud";
import { PermanentDeleteButton } from "@/components/admin/permanent-delete";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest } from "@/lib/studio-client";
import { nowLocalDateTime, toLocalDateTime, toUtcDateTime } from "@/lib/dates";

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
}
const pageByKind: Record<Kind, string> = { chapter: "My story", acknowledgement: "About", value: "Philosophy", mission: "Philosophy/Vision", vision: "Vision", philosophy: "Philosophy", milestone: "Journey" };

type Kind = "chapter" | "acknowledgement" | "value" | "mission" | "vision" | "philosophy" | "milestone";
type Section = {
  id: number; profile: number; kind: Kind; slug: string; title: string; body: string; position: number;
  is_private: boolean; source_note: string; date_precision: "" | "year" | "month" | "day";
  year: number | null; month: number | null; day: number | null;
  status: "draft" | "published" | "archived"; approved: boolean; publish_at: string | null; revision: number;
};
type Form = Omit<Section, "id" | "profile" | "revision" | "publish_at" | "year" | "month" | "day"> & {
  year: string; month: string; day: string; publish_local: string;
};
const kinds: { value: Kind; label: string }[] = [
  { value: "chapter", label: "Biography chapter" }, { value: "acknowledgement", label: "Acknowledgement" },
  { value: "value", label: "Value" }, { value: "mission", label: "Mission" }, { value: "vision", label: "Vision" },
  { value: "philosophy", label: "Philosophy" }, { value: "milestone", label: "Timeline milestone" },
];
const empty = (): Form => ({ kind: "chapter", slug: "", title: "", body: "", position: 0, is_private: true,
  source_note: "", date_precision: "", year: "", month: "", day: "", status: "draft", approved: false, publish_local: "" });
function asForm(section: Section): Form {
  const { id: _id, profile: _profile, revision: _revision, publish_at, year, month, day, ...rest } = section;
  void _id; void _profile; void _revision;
  return { ...rest, year: year?.toString() ?? "", month: month?.toString() ?? "", day: day?.toString() ?? "", publish_local: toLocalDateTime(publish_at) };
}

export default function IdentityEditor() {
  useDocumentTitle("Identity");
  const { id } = useParams<{ id: string }>();
  const [items, setItems] = useState<Section[]>([]);
  const [selected, setSelected] = useState<Section | null>(null);
  const [form, setForm] = useState<Form>(empty);
  const [initial, setInitial] = useState<Form>(empty);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const toast = useStudioToast();
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const publishMissing = form.status === "published" && form.approved && !form.publish_local;
  useUnsavedChanges(dirty);
  const load = useCallback(async () => {
    try {
      const data = await studioRequest<{ results: Section[] }>(`/api/studio/identity?profile=${id}`);
      setItems(data.results); setError(""); setLoading(false);
    } catch { setError("Unable to load identity content. Check your connection and retry."); setLoading(false); }
  }, [id]);
  useEffect(() => {
    let active = true;
    studioRequest<{ results: Section[] }>(`/api/studio/identity?profile=${id}`)
      .then((data) => { if (active) { setItems(data.results); setLoading(false); } })
      .catch(() => { if (active) { setError("Unable to load identity content. Check your connection and retry."); setLoading(false); } });
    return () => { active = false; };
  }, [id]);
  function select(item: Section | null) {
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    const next = item ? asForm(item) : empty();
    setSelected(item); setForm(next); setInitial(next); setSlugTouched(!!item); setError("");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (form.kind !== "milestone" && !form.body.trim()) { setError("Body is required for non-milestone sections."); return; }
    if (publishMissing) { setError("A published, approved section needs a publish time. Choose “Set publish time to now” or pick a date and time, then save; otherwise it stays hidden."); return; }
    setSaving(true);
    try {
      const { publish_local, year, month, day, ...rest } = form;
      const payload = { ...rest, profile: Number(id), year: year ? Number(year) : null,
        month: month ? Number(month) : null, day: day ? Number(day) : null,
        publish_at: toUtcDateTime(publish_local, selected?.publish_at ?? null) };
      const result = selected
        ? await studioRequest<Section>(`/api/studio/identity/${selected.id}`, "PATCH",
            { ...Object.fromEntries(Object.entries(payload).filter(([key]) => key !== "profile" && key !== "kind")), expected_revision: selected.revision })
        : await studioRequest<Section>("/api/studio/identity", "POST", payload);
      const next = asForm(result);
      setSelected(result); setForm(next); setInitial(next); setError(""); toast("Identity section saved.");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save identity content."); }
    finally { setSaving(false); }
  }
  async function archive(item: Section) {
    if (!window.confirm("Archive this section? It will no longer appear publicly.")) return;
    try {
      await studioRequest(`/api/studio/identity/${item.id}`, "DELETE", { expected_revision: item.revision });
      if (selected?.id === item.id) { const next = empty(); setSelected(null); setForm(next); setInitial(next); }
      toast("Section archived."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to archive section."); }
  }
  async function removePermanently(item: Section) {
    try {
      await studioRequest(`/api/studio/identity/${item.id}`, "DELETE", {
        expected_revision: item.revision, permanent: true, confirm: true,
      });
      if (selected?.id === item.id) { const next = empty(); setSelected(null); setForm(next); setInitial(next); }
      toast("Section permanently deleted."); await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete section permanently.");
      throw reason;
    }
  }
  async function restore(item: Section) {
    try {
      const result = await studioRequest<Section>(`/api/studio/identity/${item.id}`, "PATCH", { expected_revision: item.revision, status: "draft" });
      if (selected?.id === item.id) { const next = asForm(result); setSelected(result); setForm(next); setInitial(next); }
      toast("Section restored to draft."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to restore section."); }
  }
  async function move(item: Section, offset: number) {
    if (dirty && !window.confirm("Discard unsaved changes before reordering?")) return;
    const group = items.filter((entry) => entry.kind === item.kind).sort((a, b) => a.position - b.position || a.id - b.id);
    const index = group.findIndex((entry) => entry.id === item.id);
    const target = index + offset;
    if (target < 0 || target >= group.length) return;
    [group[index], group[target]] = [group[target], group[index]];
    try {
      await studioRequest("/api/studio/identity/reorder", "POST", { profile: Number(id), kind: item.kind, items: group.map((entry) => ({ id: entry.id, revision: entry.revision })) });
      const next = empty(); setSelected(null); setForm(next); setInitial(next); setSlugTouched(false); toast("Section order updated."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to reorder sections."); }
  }
  return <div className="space-y-7">
    <Breadcrumbs items={[{ label: "Studio", href: "/admin/dashboard" }, { label: "Profiles", href: "/admin/profiles" }, { label: "Profile", href: `/admin/profiles/${id}` }, { label: "Identity" }]} />
    <header><h1 className="text-3xl font-semibold">Biography and identity</h1><p className="ds-muted mt-2">Create private drafts, then explicitly approve and publish what may be shared.</p></header>
    {error && <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void load()}>Retry list</button></div>}
    <div className="grid gap-6 lg:grid-cols-2"><Card><div className="flex items-center justify-between gap-4"><h2 className="text-xl font-semibold">Sections</h2><button type="button" className="ds-button ds-button-secondary" onClick={() => select(null)}>New section</button></div>
      {loading ? <p role="status" className="mt-4">Loading…</p> : !items.length ? <p className="ds-muted mt-4">No identity sections yet.</p> : <ul className="mt-4 space-y-3">{items.map((item) => {
        const warning = item.status === "published" && item.is_private ? "Published but marked private; it will not appear publicly." : item.status === "published" && item.approved && !item.publish_at ? "Published and approved but has no publish time; it will not appear publicly." : "";
        return <li key={item.id} className="rounded border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><button type="button" className="ds-link text-left" onClick={() => select(item)}>{item.title}</button><span className="ds-muted text-xs">{item.kind} · {item.status} · {item.is_private ? "private" : "shareable"}</span></div><p className="ds-muted mt-1 text-xs">Appears on: {pageByKind[item.kind]}</p>{warning && <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300" role="status">{warning}</p>}<div className="mt-2 flex flex-wrap gap-3"><button type="button" aria-label={`Move up: ${item.title}`} className="ds-link text-sm" onClick={() => void move(item, -1)}>Move up</button><button type="button" aria-label={`Move down: ${item.title}`} className="ds-link text-sm" onClick={() => void move(item, 1)}>Move down</button>{item.status === "archived" ? <button type="button" aria-label={`Restore ${item.title}`} className="ds-link text-sm" onClick={() => void restore(item)}>Restore</button> : <button type="button" aria-label={`Archive ${item.title}`} className="ds-link text-sm" onClick={() => void archive(item)}>Archive</button>}<PermanentDeleteButton itemName={item.title} onDelete={() => removePermanently(item)} /></div></li>;
      })}</ul>}
    </Card><Card><h2 className="text-xl font-semibold">{selected ? "Edit section" : "New private section"}</h2><form onSubmit={save} className="mt-4 grid gap-4">
      <label className="ds-label">Section type<select className="ds-input" value={form.kind} disabled={!!selected} onChange={(event) => setForm({ ...form, kind: event.target.value as Kind, date_precision: "", year: "", month: "", day: "" })}>{kinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}</select></label>
      <Field id="identity-title" label="Title" value={form.title} onChange={(event) => { const title = event.target.value; setForm((current) => ({ ...current, title, slug: !slugTouched && !selected ? slugify(title) : current.slug })); }} required maxLength={200} />
      <Field id="identity-slug" label="Anchor slug" value={form.slug} onChange={(event) => { setSlugTouched(true); setForm({ ...form, slug: event.target.value }); }} required maxLength={120} pattern="[a-zA-Z0-9_-]+" hint="Auto-suggested from title for new sections; you can edit it." />
      <label className="ds-label" htmlFor="identity-body">Text{form.kind !== "milestone" ? " *" : ""}</label><textarea id="identity-body" className="ds-input min-h-32" required={form.kind !== "milestone"} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} />{form.kind !== "milestone" && <p className="ds-muted text-sm">Body is required for non-milestone identity sections.</p>}
      {form.kind === "milestone" && <fieldset className="grid gap-3"><legend className="font-semibold">Date precision</legend><label className="ds-label">Known precision<select className="ds-input" value={form.date_precision} onChange={(event) => setForm({ ...form, date_precision: event.target.value as Form["date_precision"], year: "", month: "", day: "" })}><option value="">Undated</option><option value="year">Year only</option><option value="month">Year and month</option><option value="day">Full date</option></select></label>{form.date_precision && <Field id="identity-year" label="Year" type="number" min="1" max="9999" required value={form.year} onChange={(event) => setForm({ ...form, year: event.target.value })} />}{["month", "day"].includes(form.date_precision) && <Field id="identity-month" label="Month" type="number" min="1" max="12" required value={form.month} onChange={(event) => setForm({ ...form, month: event.target.value })} />}{form.date_precision === "day" && <Field id="identity-day" label="Day" type="number" min="1" max="31" required value={form.day} onChange={(event) => setForm({ ...form, day: event.target.value })} />}</fieldset>}
      <label className="ds-label" htmlFor="identity-source">Private source note</label><textarea id="identity-source" className="ds-input" value={form.source_note} onChange={(event) => setForm({ ...form, source_note: event.target.value })} /><p className="ds-muted text-sm">Source notes are never included in public responses.</p>
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_private} onChange={(event) => setForm({ ...form, is_private: event.target.checked })} />Keep this section private</label>
      <label className="ds-label">Status<select className="ds-input" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as Form["status"] })}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={form.approved} onChange={(event) => setForm({ ...form, approved: event.target.checked })} />Approved for publication</label>
      <Field id="identity-publish" label="Publish at (your local time)" type="datetime-local" value={form.publish_local} onChange={(event) => setForm({ ...form, publish_local: event.target.value })} hint="Public content must be shareable, approved, published and due." error={publishMissing ? "Required when status is Published and approval is checked." : undefined} />
      <div><button type="button" className="ds-link" onClick={() => setForm({ ...form, publish_local: nowLocalDateTime() })}>Set publish time to now</button><span className="ds-muted text-sm"> — fills the publish time with the current local time. You still need to save the section.</span></div>
      <button type="submit" disabled={saving || !dirty || publishMissing} className="ds-button ds-button-primary">{saving ? "Saving…" : "Save section"}</button>
    </form></Card></div>
  </div>;
}
