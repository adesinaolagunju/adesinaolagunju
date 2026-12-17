"use client";

import { useEffect, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { EditorShell } from "@/components/admin/ui/editor-shell";
import { BusyButton, useBusyAction } from "@/components/admin/ui/busy-button";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { Select, TextArea, TextField, Toggle } from "@/components/admin/ui/fields";
import { ImageField } from "@/components/admin/ui/image-field";
import { MoreOptions } from "@/components/admin/ui/more-options";
import { SlugField } from "@/components/admin/ui/slug";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import { MediaLibrary, type MediaAsset } from "@/components/admin/media-library";
import { UploadImageButton } from "@/components/admin/ui/upload-image-button";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError, describeFieldErrors } from "@/lib/studio-client";
import { toLocalDateTime, toUtcDateTime } from "@/lib/dates";

/** Initiatives: tabs Initiatives · Teaching · Speaking · Media. Teaching holds programmes and teaching resources. */
type Tab = "initiatives" | "teaching" | "speaking" | "media";
type Kind = "initiatives" | "programmes" | "teaching" | "speaking" | "media";
const TABS: { key: Tab; label: string }[] = [
  { key: "initiatives", label: "Initiatives" }, { key: "teaching", label: "Teaching" },
  { key: "speaking", label: "Speaking" }, { key: "media", label: "Media" },
];
export const STAGES = [
  { value: "active", label: "Active", hint: "Running now. Shown with the Active label." },
  { value: "experiment", label: "Experiment", hint: "Trying something out. Shown with the Experiment label." },
  { value: "future", label: "Future", hint: "Planned, not started yet. Shown with the Future label." },
];

type Row = { id: number; revision: number; title: string; status: string; publish_at: string | null; [key: string]: unknown };
type Form = Record<string, unknown>;
const text = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));
const lines = (value: unknown) => (Array.isArray(value) ? value.map(String).join("\n") : "");
const toLines = (value: string) => value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

function emptyForm(): Form {
  return { title: "", slug: "", description: "", start_date: "", end_date: "", public_url: "", video_id: "",
    video_rights_approved: false, attachment_rights_approved: false, image: null, attachment: null,
    metric_label: "", metric_value: "", metric_verified: false, status: "draft", publish_local: "",
    stage: "active", location: "", outlet: "", launch_date: "", duration_weeks: "", areas: [], certificates: [] };
}
function asForm(row: Row): Form {
  return { ...row, publish_local: toLocalDateTime(typeof row.publish_at === "string" ? row.publish_at : null),
    image: typeof row.image === "number" ? row.image : null, attachment: typeof row.attachment === "number" ? row.attachment : null,
    areas: Array.isArray(row.areas) ? row.areas : [], certificates: Array.isArray(row.certificates) ? row.certificates : [] };
}

function endpointFor(kind: Kind): string {
  return `/api/studio/professional-${kind}`;
}
async function fetchEntries(kind: Kind) {
  const [people, data, media] = await Promise.all([
    studioRequest<{ results: { id: number }[] }>("/api/studio/profiles"),
    studioRequest<{ results: Row[] }>(endpointFor(kind)),
    loadMediaIndex().catch(() => new Map<number, MediaAsset>()),
  ]);
  return { profile: people.results[0]?.id ?? 0, rows: data.results, media };
}

export function InitiativesEditor() {
  return <ConfirmProvider><InitiativesBody /></ConfirmProvider>;
}

function InitiativesBody() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requested = searchParams.get("tab");
  const tab: Tab = TABS.some((item) => item.key === requested) ? (requested as Tab) : "initiatives";
  const sub = searchParams.get("kind") === "teaching" ? "teaching" : "programmes";
  const kind: Kind = tab === "teaching" ? sub : tab;

  const [profile, setProfile] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [media, setMedia] = useState<Map<number, MediaAsset>>(new Map());
  const [selected, setSelected] = useState<Row | null>(null);
  const [form, setForm] = useState<Form>(emptyForm());
  const [initial, setInitial] = useState<Form>(emptyForm());
  const [manualSlug, setManualSlug] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const actions = useBusyAction();
  const [conflict, setConflict] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const endpoint = endpointFor(kind);

  function go(next: Tab, nextKind?: "programmes" | "teaching") {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    if (nextKind) params.set("kind", nextKind); else params.delete("kind");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }
  async function setTab(next: Tab, nextKind?: "programmes" | "teaching") {
    if (next === tab && (nextKind ?? sub) === sub) return;
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    const blank = emptyForm();
    setSelected(null); setForm(blank); setInitial(blank); setManualSlug(false); setError(""); setMessage(""); setErrors({}); setEditorOpen(false);
    go(next, nextKind);
  }
  async function pick(row: Row | null, openEditor = true) {
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    const next = row ? asForm(row) : emptyForm();
    // A new entry's slug follows its title; a saved entry keeps its address (changing it would break links).
    setSelected(row); setForm(next); setInitial(next); setManualSlug(Boolean(row)); setError(""); setMessage(""); setErrors({});
    setEditorOpen(openEditor);
  }
  /** Closing the editor asks before it discards unsaved changes. */
  async function closeEditor() {
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    setForm(initial); setError(""); setEditorOpen(false);
  }
  async function load() {
    try {
      const data = await fetchEntries(kind);
      setProfile(data.profile); setRows(data.rows); setMedia(data.media); setError("");
    } catch { setError("Unable to load this content. Check your connection and retry."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    let active = true;
    fetchEntries(kind)
      .then((data) => { if (active) { setProfile(data.profile); setRows(data.rows); setMedia(data.media); setError(""); } })
      .catch(() => { if (active) setError("Unable to load this content. Check your connection and retry."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [kind]);

  async function save(mode: "draft" | "publish" | "unpublish" | "keep", event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setSaving(true); setError(""); setMessage(""); setErrors({});
    // Save draft keeps an existing entry's status; only a new entry starts as a draft.
    const status = mode === "publish" ? "published" : mode === "unpublish" || (mode === "draft" && !selected) ? "draft" : text(form.status) || "draft";
    const payload: Record<string, unknown> = {
      profile, title: text(form.title), slug: text(form.slug), description: text(form.description),
      start_date: text(form.start_date) || null, end_date: text(form.end_date) || null, public_url: text(form.public_url),
      video_id: text(form.video_id), video_rights_approved: form.video_rights_approved === true,
      attachment_rights_approved: form.attachment_rights_approved === true, image: form.image ?? null, attachment: form.attachment ?? null,
      metric_label: text(form.metric_label), metric_value: text(form.metric_value), metric_verified: form.metric_verified === true,
      status, publish_at: toUtcDateTime(text(form.publish_local), selected && typeof selected.publish_at === "string" ? selected.publish_at : null),
    };
    if (kind === "initiatives") payload.stage = text(form.stage) || "active";
    if (kind === "programmes") Object.assign(payload, { launch_date: text(form.launch_date) || null,
      duration_weeks: text(form.duration_weeks) ? Number(form.duration_weeks) : null, areas: Array.isArray(form.areas) ? form.areas : [],
      certificates: Array.isArray(form.certificates) ? form.certificates : [] });
    if (kind === "speaking") payload.location = text(form.location);
    if (kind === "media") payload.outlet = text(form.outlet);
    if (selected) payload.expected_revision = selected.revision;
    try {
      const result = selected
        ? await studioRequest<Row>(`${endpoint}/${selected.id}`, "PATCH", payload)
        : await studioRequest<Row>(endpoint, "POST", payload);
      setSelected(result); setForm(asForm(result)); setInitial(asForm(result)); setManualSlug(true);
      setMessage(mode === "publish" ? "Published. It shows on the public site when due." : mode === "unpublish" ? "Unpublished." : "Saved.");
      toast("Saved.");
      setEditorOpen(false);
      await load();
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setConflict(true);
      else if (reason instanceof StudioError && reason.fields && Object.keys(reason.fields).length) { setErrors(reason.fields); setError(describeFieldErrors(reason.fields)); }
      else setError(reason instanceof Error ? reason.message : "Unable to save.");
    } finally { setSaving(false); }
  }
  async function remove(row: Row) {
    if (!await confirm({ title: `Delete ${row.title}? This cannot be undone.`, confirmLabel: "Delete", destructive: true })) return;
    await actions.run(`delete-${row.id}`, async () => {
      try {
        await studioRequest(`${endpoint}/${row.id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
        if (selected?.id === row.id) await pick(null, false);
        toast("Entry deleted."); await load();
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete."); }
    });
  }

  const set = (key: string, value: unknown) => setForm((current) => ({ ...current, [key]: value }));
  const err = (key: string) => errors[key]?.[0];
  const stage = STAGES.find((item) => item.value === text(form.stage));
  const label = selected ? text(selected.title) || `Entry ${selected.id}` : "New entry";

  return <div className="grid gap-7">
    <header><h1 className="text-3xl font-semibold">Initiatives, teaching and speaking</h1>
      <p className="ds-muted mt-2">Published records become public when due. Do not add unverified claims or media without rights.</p></header>
    <div className="ds-tabs" role="tablist" aria-label="Initiatives sections">
      {TABS.map((item) => <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} className="ds-tab" data-studio-navigation onClick={() => void setTab(item.key)}>{item.label}</button>)}
    </div>
    {tab === "teaching" && <fieldset className="flex flex-wrap items-center gap-4"><legend className="ds-label">Teaching type</legend>
      <label className="flex items-center gap-2"><input type="radio" name="teaching-kind" checked={sub === "programmes"} onChange={() => void setTab("teaching", "programmes")} />Programmes</label>
      <label className="flex items-center gap-2"><input type="radio" name="teaching-kind" checked={sub === "teaching"} onChange={() => void setTab("teaching", "teaching")} />Teaching resources</label></fieldset>}
    {error && !editorOpen && <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void load()}>Retry</button></div>}
    {message && <p role="status" className="ds-card text-sm">{message}</p>}
    <div className="grid gap-6">
      <section className="ds-card">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Entries</h2>
          <button type="button" className="ds-button ds-button-secondary" onClick={() => void pick(null)}>New entry</button></div>
        {loading ? <p role="status" className="mt-4">Loading…</p> : !rows.length ? <p className="ds-muted mt-4">No entries yet.</p> :
          <ul className="mt-4 grid gap-3">{rows.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[color:var(--border)] pb-3">
            <button type="button" className="ds-link text-left" onClick={() => void pick(row)}>{row.title}</button>
            {tab === "initiatives" && <span className="career-badge">{STAGES.find((item) => item.value === text(row.stage))?.label ?? text(row.stage)}</span>}
            <span className="ds-muted text-xs">{row.status}</span>
            <BusyButton className="ds-link text-sm" aria-label={`Delete ${row.title}`} busy={actions.pending === `delete-${row.id}`} busyText="Deleting…"
              disabled={actions.busy} onClick={() => void remove(row)}>Delete</BusyButton>
          </li>)}</ul>}
      </section>
      <FormDialog wide open={editorOpen} error={error} title={label} onRequestClose={() => void closeEditor()}>
        <EditorShell title={label} status={text(form.status) || "draft"} publishAt={typeof selected?.publish_at === "string" ? selected.publish_at : null}
          dirty={dirty} busy={saving} actions={{ saveDraft: () => void save("draft"), publish: () => void save("publish"),
            unpublish: () => void save("unpublish"), viewOnSite: tab === "initiatives" ? "/initiatives" : tab === "speaking" ? "/initiatives#speaking" : tab === "media" ? "/initiatives#media" : "/initiatives#teaching" }}>
          <form onSubmit={(event) => void save("keep", event)} className="grid gap-5" noValidate>
            <TextField label="Title" required value={text(form.title)} error={err("title")} onChange={(e) => set("title", e.target.value)} />
            <SlugField title={text(form.title)} value={text(form.slug)} manual={manualSlug} error={err("slug")}
              onChange={(value, manual) => { set("slug", value); setManualSlug(manual); }} />
            <TextArea label="Description" value={text(form.description)} error={err("description")} onChange={(e) => set("description", e.target.value)} />
            {kind === "initiatives" && <div className="grid gap-2">
              <Select label="Stage" value={text(form.stage) || "active"} error={err("stage")} onChange={(e) => set("stage", e.target.value)}>
                {STAGES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select>
              <p className="ds-muted text-sm" id="stage-hint">{stage?.hint}</p>
            </div>}
            {kind === "programmes" && <>
              <TextField label="Platform launch date" type="date" value={text(form.launch_date)} onChange={(e) => set("launch_date", e.target.value)} />
              <TextField label="Duration in weeks" type="number" min="1" value={text(form.duration_weeks)} onChange={(e) => set("duration_weeks", e.target.value)} />
              <TextArea label="Areas (one per line)" value={lines(form.areas)} onChange={(e) => set("areas", toLines(e.target.value))} />
              <TextArea label="Certificates (one per line)" value={lines(form.certificates)} onChange={(e) => set("certificates", toLines(e.target.value))} />
            </>}
            {kind === "speaking" && <TextField label="Location" value={text(form.location)} onChange={(e) => set("location", e.target.value)} />}
            {kind === "media" && <TextField label="Outlet" value={text(form.outlet)} onChange={(e) => set("outlet", e.target.value)} />}
            <TextField label="Start date" type="date" value={text(form.start_date)} onChange={(e) => set("start_date", e.target.value)} />
            <TextField label="End date" type="date" value={text(form.end_date)} onChange={(e) => set("end_date", e.target.value)} />
            <ImageField id="initiative-image" label="Image" value={typeof form.image === "number" ? media.get(form.image) ?? null : null}
              onChange={(asset) => { if (asset) setMedia((current) => new Map(current).set(asset.id, asset)); set("image", asset?.id ?? null); }} error={err("image")} />
            <div className="flex flex-wrap items-center gap-3"><UploadImageButton label="Upload attachment" className="ds-button ds-button-secondary" onUploaded={(asset) => set("attachment", asset.id)} onError={setError} /><MediaLibrary label="Choose attachment" dialogId="initiative-attachment" onSelect={(asset) => set("attachment", asset.id)} />
              <span className="ds-muted text-sm">Attachment: {typeof form.attachment === "number" ? `#${form.attachment}` : "none"}</span></div>
            <MoreOptions label="More options">
              <TextField label="Public URL" value={text(form.public_url)} onChange={(e) => set("public_url", e.target.value)} />
              <TextField label="Video ID" value={text(form.video_id)} onChange={(e) => set("video_id", e.target.value)} />
              <Toggle id="initiative-video-rights" label="Video rights approved" checked={form.video_rights_approved === true} onChange={(v) => set("video_rights_approved", v)} />
              <Toggle id="initiative-attachment-rights" label="Attachment rights approved" checked={form.attachment_rights_approved === true} onChange={(v) => set("attachment_rights_approved", v)} />
              <TextField label="Metric label" value={text(form.metric_label)} onChange={(e) => set("metric_label", e.target.value)} />
              <TextField label="Metric value" value={text(form.metric_value)} onChange={(e) => set("metric_value", e.target.value)} />
              <Toggle id="initiative-metric-verified" label="Metric verified" checked={form.metric_verified === true} onChange={(v) => set("metric_verified", v)} />
              <TextField label="Publish at (optional)" type="datetime-local" value={text(form.publish_local)} onChange={(e) => set("publish_local", e.target.value)} />
            </MoreOptions>
          </form>
        </EditorShell>
      </FormDialog>
    </div>
    <ConflictDialog open={conflict} unsaved={form} onReload={() => { setConflict(false); void load(); }} onClose={() => setConflict(false)} />
  </div>;
}
