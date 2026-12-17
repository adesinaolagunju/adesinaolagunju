"use client";

import { ArrowDown, ArrowUp, ExternalLink, Pencil, Star } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { BusyButton } from "@/components/admin/ui/busy-button";
import { TextField, Toggle } from "@/components/admin/ui/fields";
import { StatusChip } from "@/components/admin/status-chip";
import { useStudioToast } from "@/components/admin/studio-shell";
import { FeatureOffNotice, useFeature } from "@/components/admin/site/features-page";
import { studioRequest, StudioError, describeFieldErrors } from "@/lib/studio-client";
import { safeHref } from "@/lib/site-chrome";
import { slugify, uniqueSlug } from "@/lib/slug";

/** Phase R10: the buttons on /links, in order. Each is published (shown) or a draft (hidden). */
type Row = { id: number; revision: number; slug: string; title: string; description: string; url: string; highlight: boolean;
  position: number; status: string; publish_at: string | null };
type Form = { title: string; description: string; url: string; highlight: boolean; visible: boolean };

export function LinksEditor() {
  return <ConfirmProvider><LinksBody /></ConfirmProvider>;
}

function LinksBody() {
  const toast = useStudioToast();
  const confirm = useConfirm();
  const [profile, setProfile] = useState<number | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [moving, setMoving] = useState<number | null>(null);
  const enabled = useFeature(profile, "links_page");

  const load = useCallback(async () => {
    try {
      const [people, data] = await Promise.all([
        studioRequest<{ results: { id: number }[] }>("/api/studio/profiles"),
        studioRequest<{ results: Row[] }>("/api/studio/editorial-links"),
      ]);
      setProfile(people.results[0]?.id ?? null);
      setRows(data.results.filter((row) => row.status !== "archived").sort((a, b) => a.position - b.position || a.id - b.id));
      setError("");
    } catch { setError("Unable to load your links. Check your connection and retry."); }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  /** Swap two neighbours: both get fresh positions 0, 1, 2… so the order stays stable whatever was saved before. */
  async function move(index: number, direction: -1 | 1) {
    if (!rows) return;
    const target = index + direction;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    setMoving(rows[index].id);
    try {
      for (const [position, row] of next.entries()) {
        if (row.position !== position) await studioRequest(`/api/studio/editorial-links/${row.id}`, "PATCH", { expected_revision: row.revision, position });
      }
      await load();
    } catch {
      setError("The order was not saved. Reload and try again.");
      await load();
    } finally { setMoving(null); }
  }
  async function remove(row: Row) {
    if (!await confirm({ title: `Delete “${row.title}”?`, description: "This cannot be undone.", confirmLabel: "Delete", destructive: true })) return;
    try {
      await studioRequest(`/api/studio/editorial-links/${row.id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
      toast("Link deleted."); setEditing(null); await load();
    } catch { setError("The link was not deleted. Reload and try again."); }
  }

  if (error && !rows) return <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void load()}>Retry</button></div>;
  if (!rows || !profile) return <p role="status">Loading your links…</p>;

  return <div className="grid gap-7">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold">Links page</h1>
        <p className="ds-muted mt-2">One page with big buttons, at /links: put that address in your Instagram, TikTok or X bio. Your photo, name,
          headline and social icons are added for you.</p></div>
      <div className="flex flex-wrap gap-2">
        {enabled && <a className="ds-button ds-button-secondary inline-flex items-center gap-2" href="/links" target="_blank" rel="noopener noreferrer">
          View page<ExternalLink aria-hidden="true" size={16} /></a>}
        <button type="button" className="ds-button ds-button-primary" onClick={() => setEditing("new")}>Add a link</button>
      </div>
    </header>
    {enabled === false && <FeatureOffNotice name="The links page" />}
    {error && <div role="alert" className="ds-card">{error}</div>}
    {rows.length === 0
      ? <div className="ds-card grid gap-2"><h2 className="text-xl font-semibold">Add your first link</h2>
        <p className="ds-muted">For example “See my work” to /work, “Book a call” to your calendar, or your latest article.</p></div>
      : <ol className="grid gap-3" aria-label="Links, in order">{rows.map((row, index) => <li key={row.id} className="ds-card flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-1">
          <span className="flex flex-wrap items-center gap-2"><strong>{row.title}</strong>
            {row.highlight && <span className="studio-badge"><Star aria-hidden="true" size={12} /> Highlighted</span>}
            <StatusChip status={row.status === "published" ? "published" : "draft"} /></span>
          <span className="ds-muted text-sm break-all">{row.url}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="ds-button ds-button-secondary studio-small-button" aria-label={`Move ${row.title} up`}
            disabled={index === 0 || moving !== null} onClick={() => void move(index, -1)}><ArrowUp aria-hidden="true" size={16} /></button>
          <button type="button" className="ds-button ds-button-secondary studio-small-button" aria-label={`Move ${row.title} down`}
            disabled={index === rows.length - 1 || moving !== null} onClick={() => void move(index, 1)}><ArrowDown aria-hidden="true" size={16} /></button>
          <button type="button" className="ds-button ds-button-secondary studio-small-button inline-flex items-center gap-1" onClick={() => setEditing(row)}>
            <Pencil aria-hidden="true" size={14} />Edit<span className="sr-only"> {row.title}</span></button>
        </div>
      </li>)}</ol>}
    {editing && <LinkForm key={editing === "new" ? "new" : editing.id} row={editing === "new" ? null : editing} profile={profile} nextPosition={rows.length}
      taken={rows.map((row) => row.slug)} onClose={() => setEditing(null)} onDelete={remove}
      onSaved={async (text) => { toast(text); setEditing(null); await load(); }} />}
  </div>;
}

function LinkForm({ row, profile, nextPosition, taken, onClose, onSaved, onDelete }: {
  row: Row | null; profile: number; nextPosition: number; taken: string[]; onClose: () => void;
  onSaved: (message: string) => Promise<void>; onDelete: (row: Row) => Promise<void>;
}) {
  const [form, setForm] = useState<Form>(() => row
    ? { title: row.title, description: row.description, url: row.url, highlight: row.highlight, visible: row.status === "published" }
    : { title: "", description: "", url: "", highlight: false, visible: true });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value }));

  /** A slug no other link uses (links have no public address of their own; the slug only identifies the row). */
  function newSlug(): string {
    return uniqueSlug(slugify(form.title).slice(0, 100) || "link", taken);
  }

  async function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const url = form.url.trim();
    const problems: Record<string, string[]> = {};
    if (!form.title.trim()) problems.title = ["A button needs a title."];
    if (!safeHref(url)) problems.url = ["Use a path on this site (/…), an https:// address, mailto: or tel:."];
    if (Object.keys(problems).length) { setErrors(problems); setError("Not saved. Fix the fields marked below."); return; }
    setSaving(true); setError(""); setErrors({});
    const payload: Record<string, unknown> = { profile, title: form.title.trim(), description: form.description.trim(), url,
      highlight: form.highlight, status: form.visible ? "published" : "draft" };
    try {
      if (row) await studioRequest(`/api/studio/editorial-links/${row.id}`, "PATCH", { ...payload, expected_revision: row.revision });
      else await studioRequest("/api/studio/editorial-links", "POST", { ...payload, slug: newSlug(), position: nextPosition, publish_at: null });
      await onSaved(row ? "Link saved." : "Link added.");
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setError("This link was changed in another window. Close and reopen it to see the latest version.");
      else if (reason instanceof StudioError && reason.fields && Object.keys(reason.fields).length) { setErrors(reason.fields); setError(describeFieldErrors(reason.fields)); }
      else setError(reason instanceof Error ? reason.message : "Unable to save this link.");
    } finally { setSaving(false); }
  }

  return <FormDialog open error={error} title={row ? `Edit “${row.title}”` : "Add a link"} onRequestClose={onClose}>
    <form onSubmit={(event) => void save(event)} className="grid gap-5" noValidate>
      <TextField label="Button text" required maxLength={80} placeholder="See my work" value={form.title} error={errors.title?.[0]}
        onChange={(event) => set("title", event.target.value)} autoFocus />
      <TextField label="Address" required maxLength={500} placeholder="/work or https://…" hint="A page on your site (/work), an https:// address, mailto: or tel:."
        value={form.url} error={errors.url?.[0]} onChange={(event) => set("url", event.target.value)} />
      <TextField label="Small text under the button (optional)" maxLength={120} placeholder="30 minutes, free" value={form.description}
        error={errors.description?.[0]} onChange={(event) => set("description", event.target.value)} />
      <Toggle id="link-highlight" label="Highlight this button" hint="Shown in your main colour. Use it for one or two links at most."
        checked={form.highlight} onChange={(value) => set("highlight", value)} />
      <Toggle id="link-visible" label="Show on the page" hint="Switch off to keep the link here without showing it."
        checked={form.visible} onChange={(value) => set("visible", value)} />
      <div className="flex flex-wrap items-center gap-3">
        <BusyButton type="submit" className="ds-button ds-button-primary" busy={saving} busyText="Saving…">{row ? "Save" : "Add link"}</BusyButton>
        <button type="button" className="ds-button ds-button-secondary" disabled={saving} onClick={onClose}>Cancel</button>
        {row && <button type="button" className="ds-button studio-danger-button ml-auto" disabled={saving} onClick={() => void onDelete(row)}>Delete</button>}
      </div>
    </form>
  </FormDialog>;
}
