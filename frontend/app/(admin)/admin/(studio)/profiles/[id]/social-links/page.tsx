"use client";

import { useDocumentTitle } from "@/components/shared/use-document-title";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Breadcrumbs, Card, Field } from "@/components/design-system/primitives";
import { useUnsavedChanges } from "@/components/admin/crud";
import { PermanentDeleteButton } from "@/components/admin/permanent-delete";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError } from "@/lib/studio-client";
import { nowLocalDateTime, toLocalDateTime, toUtcDateTime } from "@/lib/dates";

type Item = { id: number; profile: number; slug: string; label: string; url: string; position: number; status: "draft"|"published"|"archived"; approved: boolean; publish_at: string | null; revision: number };
type Form = { slug: string; label: string; url: string; position: string; status: Item["status"]; approved: boolean; publish_local: string };

const empty = (): Form => ({ slug: "", label: "", url: "", position: "0", status: "draft", approved: false, publish_local: "" });
const asForm = (item: Item): Form => ({ slug: item.slug, label: item.label, url: item.url, position: String(item.position), status: item.status, approved: item.approved, publish_local: toLocalDateTime(item.publish_at) });

export default function SocialLinksPage() {
  useDocumentTitle("Social links");
  const { id } = useParams<{ id: string }>();
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<Item | null>(null);
  const [form, setForm] = useState<Form>(empty());
  const [initial, setInitial] = useState<Form>(empty());
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const toast = useStudioToast();
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  useUnsavedChanges(dirty);

  const load = useCallback(async () => {
    try {
      const data = await studioRequest<{ results: Item[] }>(`/api/studio/social-links?profile=${id}`);
      setItems(Array.isArray(data.results) ? data.results : []); setError(""); setLoading(false);
    } catch { setError("Unable to load social links."); setLoading(false); }
  }, [id]);

  useEffect(() => { let active = true; studioRequest<{ results: Item[] }>(`/api/studio/social-links?profile=${id}`).then((d) => { if (active) { setItems(Array.isArray(d.results) ? d.results : []); setLoading(false); } }).catch(() => { if (active) { setError("Unable to load social links."); setLoading(false); } }); return () => { active = false; }; }, [id]);

  function select(item: Item | null) {
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    const next = item ? asForm(item) : empty();
    setSelected(item); setForm(next); setInitial(next); setError(""); setFieldErrors({});
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setFieldErrors({});
    try {
      const payload = { slug: form.slug, label: form.label, url: form.url, position: Number(form.position || 0), status: form.status, approved: form.approved, publish_at: toUtcDateTime(form.publish_local, selected?.publish_at ?? null) };
      const result = selected
        ? await studioRequest<Item>(`/api/studio/social-links/${selected.id}`, "PATCH", { ...payload, expected_revision: selected.revision })
        : await studioRequest<Item>("/api/studio/social-links", "POST", { ...payload, profile: Number(id) });
      setSelected(result); setForm(asForm(result)); setInitial(asForm(result)); toast(selected ? "Social link updated." : "Social link created."); await load();
    } catch (reason) {
      if (reason instanceof StudioError && reason.fields) { setFieldErrors(reason.fields); setError("Please correct the highlighted fields."); }
      else setError(reason instanceof Error ? reason.message : "Unable to save social link.");
    } finally { setSaving(false); }
  }

  async function archive(item: Item) {
    if (!window.confirm(`Archive social link “${item.label}”? It will no longer be public.`)) return;
    try {
      await studioRequest(`/api/studio/social-links/${item.id}`, "DELETE", { expected_revision: item.revision });
      if (selected?.id === item.id) select(null); toast("Social link archived."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to archive social link."); }
  }

  async function removePermanently(item: Item) {
    try {
      await studioRequest(`/api/studio/social-links/${item.id}`, "DELETE", {
        expected_revision: item.revision, permanent: true, confirm: true,
      });
      if (selected?.id === item.id) select(null); toast("Social link permanently deleted."); await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete social link permanently.");
      throw reason;
    }
  }

  return <div className="space-y-7">
    <Breadcrumbs items={[{ label: "Studio", href: "/admin/dashboard" }, { label: "Profiles", href: "/admin/profiles" }, { label: "Profile", href: `/admin/profiles/${id}` }, { label: "Social links" }]} />
    <header><h1 className="text-3xl font-semibold">Social links</h1><p className="ds-muted mt-2">Manage public profile social links. Archive hides a link; permanent deletion cannot be undone.</p></header>
    {error && <div role="alert" className="ds-card">{error}</div>}
    <div className="grid gap-6 lg:grid-cols-2">
      <Card><div className="flex items-center justify-between gap-4"><h2 className="text-xl font-semibold">Links</h2><button type="button" className="ds-button ds-button-secondary" onClick={() => select(null)}>New link</button></div>
        {loading ? <p role="status" className="mt-4">Loading…</p> : !items.length ? <p className="ds-muted mt-4">No social links yet.</p> : <ul className="mt-4 space-y-3">{items.map((item) => <li key={item.id} className="rounded border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><button type="button" className="ds-link text-left" onClick={() => select(item)}>{item.label}</button><span className="ds-muted text-xs">{item.status} · pos {item.position}</span></div><p className="ds-muted mt-1 break-all text-xs">{item.url}</p><div className="mt-2"><button type="button" className="ds-link text-sm" onClick={() => void archive(item)}>Archive</button> · <PermanentDeleteButton itemName={item.label} onDelete={() => removePermanently(item)} /></div></li>)}</ul>}
      </Card>
      <Card><h2 className="text-xl font-semibold">{selected ? "Edit social link" : "New social link"}</h2>
        <form onSubmit={save} className="mt-4 grid gap-4">
          <Field id="social-label" label="Label" required maxLength={80} value={form.label} onChange={(e) => { setForm({ ...form, label: e.target.value }); setFieldErrors((c) => ({...c, label: []})); }} error={fieldErrors.label?.[0]} />
          <Field id="social-slug" label="Slug" required maxLength={120} pattern="[a-zA-Z0-9_-]+" value={form.slug} onChange={(e) => { setForm({ ...form, slug: e.target.value }); setFieldErrors((c) => ({...c, slug: []})); }} error={fieldErrors.slug?.[0]} />
          <Field id="social-url" label="URL" required maxLength={500} type="url" value={form.url} onChange={(e) => { setForm({ ...form, url: e.target.value }); setFieldErrors((c) => ({...c, url: []})); }} hint="Use a full http or https URL." error={fieldErrors.url?.[0]} />
          <Field id="social-position" label="Position" type="number" min="0" value={form.position} onChange={(e) => { setForm({ ...form, position: e.target.value }); setFieldErrors((c) => ({...c, position: []})); }} error={fieldErrors.position?.[0]} />
          <label className="ds-label">Status<select className="ds-input" value={form.status} onChange={(e) => { setForm({ ...form, status: e.target.value as Item["status"] }); setFieldErrors((c) => ({...c, status: []})); }}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>{fieldErrors.status?.[0] && <p className="text-sm font-medium text-red-700 dark:text-red-300" role="alert">{fieldErrors.status[0]}</p>}
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.approved} onChange={(e) => setForm({ ...form, approved: e.target.checked })} />Approved for publication</label>
          <Field id="social-publish" label="Publish at (your local time)" type="datetime-local" value={form.publish_local} onChange={(e) => { setForm({ ...form, publish_local: e.target.value }); setFieldErrors((c) => ({...c, publish_at: []})); }} error={fieldErrors.publish_at?.[0]} hint="Public visibility also requires site settings to show social links and profile/settings to be public." />
          <div><button type="button" className="ds-link" onClick={() => setForm({ ...form, publish_local: nowLocalDateTime() })}>Set publish time to now</button><span className="ds-muted text-sm"> — fills the publish time with the current local time. You still need to save changes.</span></div>
          <div className="flex flex-wrap gap-3"><button type="submit" className="ds-button ds-button-primary" disabled={saving || !dirty}>{saving ? "Saving…" : selected ? "Save changes" : "Create link"}</button>{selected && <button type="button" className="ds-button ds-button-secondary" onClick={() => select(null)}>Cancel</button>}</div>
        </form>
      </Card>
    </div>
  </div>;
}
