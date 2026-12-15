"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { EditorShell } from "@/components/admin/ui/editor-shell";
import { BusyButton, useBusyAction } from "@/components/admin/ui/busy-button";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { TextArea, TextField } from "@/components/admin/ui/fields";
import { MoreOptions } from "@/components/admin/ui/more-options";
import { SlugField } from "@/components/admin/ui/slug";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError, describeFieldErrors } from "@/lib/studio-client";
import { toLocalDateTime, toUtcDateTime } from "@/lib/dates";

/** Influences: people, books and ideas that shaped the work. Influence does not imply endorsement. */
type Row = { id: number; revision: number; name: string; slug: string; contribution: string; category: string; public_url: string;
  book_title: string; book_url: string; private_note: string; position: number; status: string; publish_at: string | null };
type Form = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));

function emptyForm(): Form {
  return { name: "", slug: "", contribution: "", category: "", public_url: "", book_title: "", book_url: "", private_note: "",
    position: 0, status: "draft", publish_local: "" };
}
function asForm(row: Row): Form {
  return { ...row, publish_local: toLocalDateTime(typeof row.publish_at === "string" ? row.publish_at : null) };
}

async function fetchInfluences(): Promise<{ profile: number; rows: Row[] }> {
  const [people, data] = await Promise.all([
    studioRequest<{ results: { id: number }[] }>("/api/studio/profiles"),
    studioRequest<{ results: Row[] }>("/api/studio/editorial-influences"),
  ]);
  return { profile: people.results[0]?.id ?? 0, rows: data.results };
}

export function InfluencesEditor() {
  return <ConfirmProvider><InfluencesBody /></ConfirmProvider>;
}

function InfluencesBody() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const [profile, setProfile] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [selected, setSelected] = useState<Row | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<Form>(emptyForm());
  const [initial, setInitial] = useState<Form>(emptyForm());
  const [manualSlug, setManualSlug] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [loading, setLoading] = useState(true);
  const actions = useBusyAction();
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);

  async function load() {
    try { const data = await fetchInfluences(); setProfile(data.profile); setRows(data.rows); setError(""); }
    catch { setError("Unable to load influences. Check your connection and retry."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    fetchInfluences()
      .then((data) => { if (active) { setProfile(data.profile); setRows(data.rows); setError(""); } })
      .catch(() => { if (active) setError("Unable to load influences. Check your connection and retry."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function pick(row: Row | null, openEditor = true) {
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    const next = row ? asForm(row) : emptyForm();
    setSelected(row); setForm(next); setInitial(next); setManualSlug(Boolean(row)); setErrors({}); setError(""); setMessage("");
    setEditorOpen(openEditor);
  }
  /** Closing the editor asks before it discards unsaved changes. */
  async function closeEditor() {
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    setForm(initial); setError(""); setEditorOpen(false);
  }

  /** mode: "draft" keeps an existing entry's status; "publish" and "unpublish" change it. */
  async function save(mode: "draft" | "publish" | "unpublish" | "keep", event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setSaving(true); setError(""); setErrors({}); setMessage("");
    const status = mode === "publish" ? "published" : mode === "unpublish" || (mode === "draft" && !selected) ? "draft" : text(form.status) || "draft";
    const payload: Record<string, unknown> = {
      profile, name: text(form.name), slug: text(form.slug), contribution: text(form.contribution), category: text(form.category),
      public_url: text(form.public_url), book_title: text(form.book_title), book_url: text(form.book_url), private_note: text(form.private_note),
      position: Number(text(form.position) || 0), status,
      publish_at: toUtcDateTime(text(form.publish_local), selected && typeof selected.publish_at === "string" ? selected.publish_at : null),
    };
    if (selected) payload.expected_revision = selected.revision;
    try {
      const saved = selected
        ? await studioRequest<Row>(`/api/studio/editorial-influences/${selected.id}`, "PATCH", payload)
        : await studioRequest<Row>("/api/studio/editorial-influences", "POST", payload);
      setSelected(saved); setForm(asForm(saved)); setInitial(asForm(saved)); setManualSlug(true);
      setMessage(mode === "publish" ? "Published." : mode === "unpublish" ? "Unpublished." : "Saved.");
      toast("Influence saved.");
      setEditorOpen(false);
      await load();
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setConflict(true);
      else if (reason instanceof StudioError && reason.fields && Object.keys(reason.fields).length) { setErrors(reason.fields); setError(describeFieldErrors(reason.fields)); }
      else setError(reason instanceof Error ? reason.message : "Unable to save this influence.");
    } finally { setSaving(false); }
  }
  async function remove(row: Row) {
    if (!await confirm({ title: `Delete ${row.name}? This cannot be undone.`, confirmLabel: "Delete", destructive: true })) return;
    await actions.run(`delete-${row.id}`, async () => {
      try {
        await studioRequest(`/api/studio/editorial-influences/${row.id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
        if (selected?.id === row.id) await pick(null, false);
        toast("Influence deleted."); await load();
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete this influence."); }
    });
  }

  const set = (key: string, value: unknown) => setForm((current) => ({ ...current, [key]: value }));
  const err = (key: string) => errors[key]?.[0];

  return <div className="grid gap-6">
    <p className="ds-muted text-sm">Influence does not imply endorsement.</p>
    {error && !editorOpen && <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void load()}>Retry</button></div>}
    {message && <p role="status" className="ds-card text-sm">{message}</p>}
    <div className="grid gap-6">
      <div className="ds-card">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg font-semibold">Entries</h3>
          <button type="button" className="ds-button ds-button-secondary" onClick={() => void pick(null)}>New influence</button></div>
        {loading ? <p role="status" className="mt-4">Loading…</p> : !rows.length ? <p className="ds-muted mt-4">No influences yet.</p> :
          <ul className="mt-4 grid gap-3">{rows.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="ds-link text-left" onClick={() => void pick(row)}>{row.name}</button>
            <span className="ds-muted text-xs">{row.status}</span>
            <BusyButton className="ds-link text-sm" aria-label={`Delete ${row.name}`} busy={actions.pending === `delete-${row.id}`} busyText="Deleting…"
              disabled={actions.busy} onClick={() => void remove(row)}>Delete</BusyButton>
          </li>)}</ul>}
      </div>
      <FormDialog wide open={editorOpen} error={error} title={selected ? selected.name : "New influence"} onRequestClose={() => void closeEditor()}>
        <EditorShell title={selected ? selected.name : "New influence"} status={text(form.status) || "draft"}
          publishAt={selected && typeof selected.publish_at === "string" ? selected.publish_at : null} dirty={dirty} busy={saving}
          actions={{ saveDraft: () => void save("draft"), publish: () => void save("publish"), unpublish: () => void save("unpublish"), viewOnSite: "/about" }}>
          <form onSubmit={(event) => void save("keep", event)} className="grid gap-5" noValidate>
            <TextField label="Name" required value={text(form.name)} error={err("name")} onChange={(e) => set("name", e.target.value)} />
            <SlugField title={text(form.name)} value={text(form.slug)} manual={manualSlug} error={err("slug")}
              onChange={(value, manual) => { set("slug", value); setManualSlug(manual); }} />
            <TextArea label="Why it matters" value={text(form.contribution)} error={err("contribution")} onChange={(e) => set("contribution", e.target.value)} />
            <TextField label="Book title" value={text(form.book_title)} error={err("book_title")} onChange={(e) => set("book_title", e.target.value)} />
            <TextField label="Book link" value={text(form.book_url)} error={err("book_url")} onChange={(e) => set("book_url", e.target.value)} />
            <MoreOptions label="More options">
              <TextField label="Category" value={text(form.category)} onChange={(e) => set("category", e.target.value)} />
              <TextField label="Public link" value={text(form.public_url)} error={err("public_url")} onChange={(e) => set("public_url", e.target.value)} />
              <TextArea label="Private note" hint="Never shown publicly." value={text(form.private_note)} onChange={(e) => set("private_note", e.target.value)} />
              <TextField label="Position" type="number" min="0" value={text(form.position)} onChange={(e) => set("position", e.target.value)} />
              <TextField label="Publish at (optional)" type="datetime-local" value={text(form.publish_local)} onChange={(e) => set("publish_local", e.target.value)} />
            </MoreOptions>
          </form>
        </EditorShell>
      </FormDialog>
    </div>
    <ConflictDialog open={conflict} unsaved={form} onReload={() => { setConflict(false); void load(); }} onClose={() => setConflict(false)} />
  </div>;
}
