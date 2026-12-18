"use client";

import { ArrowDown, ArrowUp, Pencil } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useConfirm } from "@/components/admin/ui/confirm";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { BusyButton } from "@/components/admin/ui/busy-button";
import { Select, TextArea, TextField, Toggle } from "@/components/admin/ui/fields";
import { StatusChip } from "@/components/admin/status-chip";
import { ImageField } from "@/components/admin/ui/image-field";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import type { MediaAsset } from "@/components/admin/media-library";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError, describeFieldErrors } from "@/lib/studio-client";

/**
 * Phase R10 part 2: an ordered list of short items (stats, steps, questions, awards, languages) edited in a dialog.
 * Each item is shown on the site ("published") or hidden ("draft"); the order is the `position` field.
 */
export type FieldSpec = {
  key: string; label: string; kind: "text" | "textarea" | "select" | "year" | "url" | "checkboxes" | "image";
  required?: boolean; max?: number; hint?: string; placeholder?: string; options?: { value: string; label: string }[];
};
export type ListSpec = {
  /** The Studio proxy resource, e.g. "editorial-stats". */
  resource: string;
  /** "stat", used in buttons and messages ("Add a stat"). */
  noun: string;
  fields: FieldSpec[];
  /** The line shown for an item in the list. */
  summary: (item: Item) => string;
  detail?: (item: Item) => string;
  empty: string;
};
type Item = Record<string, unknown> & { id: number; revision: number; position: number; status: string };

/** "a stat", "an award". */
export const withArticle = (noun: string) => `${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`;
const str = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));

export function SimpleListEditor({ spec, profile, notice }: { spec: ListSpec; profile: number; notice?: ReactNode }) {
  const toast = useStudioToast();
  const confirm = useConfirm();
  const [rows, setRows] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [moving, setMoving] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await studioRequest<{ results: Item[] }>(`/api/studio/${spec.resource}`);
      setRows(data.results.filter((row) => row.status !== "archived").sort((a, b) => a.position - b.position || a.id - b.id));
      setError("");
    } catch { setError("Unable to load this list. Check your connection and retry."); }
  }, [spec.resource]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  /** Swap two neighbours, then renumber every row 0, 1, 2… so the saved order is always exact. */
  async function move(index: number, direction: -1 | 1) {
    if (!rows) return;
    const target = index + direction;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    setMoving(true);
    try {
      for (const [position, row] of next.entries()) {
        if (row.position !== position) await studioRequest(`/api/studio/${spec.resource}/${row.id}`, "PATCH", { expected_revision: row.revision, position });
      }
    } catch { setError("The order was not saved. Reload and try again."); }
    await load();
    setMoving(false);
  }
  async function remove(row: Item) {
    if (!await confirm({ title: `Delete “${spec.summary(row)}”?`, description: "This cannot be undone.", confirmLabel: "Delete", destructive: true })) return;
    try {
      await studioRequest(`/api/studio/${spec.resource}/${row.id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
      toast("Deleted."); setEditing(null); await load();
    } catch { setError("Not deleted. Reload and try again."); }
  }

  if (error && !rows) return <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void load()}>Retry</button></div>;
  if (!rows) return <p role="status" className="ds-muted">Loading…</p>;
  const label = `${spec.noun[0].toUpperCase()}${spec.noun.slice(1)}s, in order`;

  return <div className="grid gap-5">
    {notice}
    {error && <div role="alert" className="ds-card">{error}</div>}
    <div><button type="button" className="ds-button ds-button-primary" onClick={() => setEditing("new")}>Add {withArticle(spec.noun)}</button></div>
    {rows.length === 0
      ? <p className="ds-card ds-muted">{spec.empty}</p>
      : <ol className="grid gap-3" aria-label={label}>{rows.map((row, index) => <li key={row.id} className="ds-card flex flex-wrap items-center justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <span className="flex flex-wrap items-center gap-2"><strong className="break-words">{spec.summary(row)}</strong>
            <StatusChip status={row.status === "published" ? "published" : "draft"} /></span>
          {spec.detail?.(row) && <span className="ds-muted line-clamp-2 text-sm">{spec.detail(row)}</span>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="ds-button ds-button-secondary studio-small-button" aria-label={`Move ${spec.summary(row)} up`}
            disabled={index === 0 || moving} onClick={() => void move(index, -1)}><ArrowUp aria-hidden="true" size={16} /></button>
          <button type="button" className="ds-button ds-button-secondary studio-small-button" aria-label={`Move ${spec.summary(row)} down`}
            disabled={index === rows.length - 1 || moving} onClick={() => void move(index, 1)}><ArrowDown aria-hidden="true" size={16} /></button>
          <button type="button" className="ds-button ds-button-secondary studio-small-button inline-flex items-center gap-1" onClick={() => setEditing(row)}>
            <Pencil aria-hidden="true" size={14} />Edit<span className="sr-only"> {spec.summary(row)}</span></button>
        </div>
      </li>)}</ol>}
    {editing && <ItemForm key={editing === "new" ? "new" : editing.id} spec={spec} row={editing === "new" ? null : editing} profile={profile}
      nextPosition={rows.length} onClose={() => setEditing(null)} onDelete={remove}
      onSaved={async (text) => { toast(text); setEditing(null); await load(); }} />}
  </div>;
}

function ItemForm({ spec, row, profile, nextPosition, onClose, onSaved, onDelete }: {
  spec: ListSpec; row: Item | null; profile: number; nextPosition: number; onClose: () => void;
  onSaved: (message: string) => Promise<void>; onDelete: (row: Item) => Promise<void>;
}) {
  const [values, setValues] = useState<Record<string, unknown>>(() => Object.fromEntries(spec.fields.map((field) => {
    if (field.kind === "checkboxes") return [field.key, row && Array.isArray(row[field.key]) ? row[field.key] : []];
    if (field.kind === "image") return [field.key, row && typeof row[field.key] === "number" ? row[field.key] : null];
    return [field.key, row ? str(row[field.key]) : field.kind === "select" ? field.options?.[0]?.value ?? "" : ""];
  })));
  // Thumbnails of chosen images come from the media library list (loaded only when the form has an image field).
  const [media, setMedia] = useState<Map<number, MediaAsset>>(new Map());
  const hasImage = spec.fields.some((field) => field.kind === "image");
  useEffect(() => {
    if (!hasImage) return;
    let active = true;
    loadMediaIndex().then((index) => { if (active) setMedia(index); }).catch(() => undefined);
    return () => { active = false; };
  }, [hasImage]);
  const [visible, setVisible] = useState(row ? row.status === "published" : true);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const problems: Record<string, string[]> = {};
    const payload: Record<string, unknown> = { status: visible ? "published" : "draft" };
    for (const field of spec.fields) {
      if (field.kind === "checkboxes" || field.kind === "image") { payload[field.key] = values[field.key]; continue; }
      const value = str(values[field.key]).trim();
      if (field.required && !value) problems[field.key] = ["This field is required."];
      if (field.kind === "year") {
        if (value && !/^\d{4}$/.test(value)) problems[field.key] = ["Enter a year such as 2025."];
        payload[field.key] = value ? Number(value) : null;
      } else payload[field.key] = value;
    }
    if (Object.keys(problems).length) { setErrors(problems); setError("Not saved. Fix the fields marked below."); return; }
    setSaving(true); setError(""); setErrors({});
    try {
      if (row) await studioRequest(`/api/studio/${spec.resource}/${row.id}`, "PATCH", { ...payload, expected_revision: row.revision });
      else await studioRequest(`/api/studio/${spec.resource}`, "POST", { ...payload, profile, position: nextPosition, publish_at: null });
      await onSaved(row ? "Saved." : "Added.");
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setError("This item was changed in another window. Close and reopen it to see the latest version.");
      else if (reason instanceof StudioError && reason.fields && Object.keys(reason.fields).length) { setErrors(reason.fields); setError(describeFieldErrors(reason.fields)); }
      else setError(reason instanceof Error ? reason.message : "Not saved.");
    } finally { setSaving(false); }
  }

  const set = (key: string, value: unknown) => setValues((current) => ({ ...current, [key]: value }));
  return <FormDialog open error={error} title={row ? `Edit ${spec.noun}` : `Add ${withArticle(spec.noun)}`} onRequestClose={onClose}>
    <form onSubmit={(event) => void save(event)} className="grid gap-5" noValidate>
      {spec.fields.map((field, index) => {
        if (field.kind === "checkboxes") {
          const chosen = Array.isArray(values[field.key]) ? values[field.key] as string[] : [];
          return <fieldset key={field.key} className="grid gap-2"><legend className="ds-label">{field.label}</legend>
            {field.hint && <p className="ds-muted text-xs">{field.hint}</p>}
            <div className="flex flex-wrap gap-2">{field.options?.map((option) => <label key={option.value} className="career-badge">
              <input type="checkbox" className="mr-1" checked={chosen.includes(option.value)}
                onChange={(event) => set(field.key, event.target.checked ? [...chosen, option.value] : chosen.filter((item) => item !== option.value))} />
              {option.label}</label>)}</div>
            {errors[field.key]?.[0] && <p role="alert" className="text-sm text-red-700">{errors[field.key][0]}</p>}
          </fieldset>;
        }
        if (field.kind === "image") {
          const id = typeof values[field.key] === "number" ? values[field.key] as number : null;
          return <ImageField key={field.key} id={`${spec.resource}-${field.key}`} label={field.label} hint={field.hint} error={errors[field.key]?.[0]}
            value={id ? media.get(id) ?? null : null}
            onChange={(asset) => { if (asset) setMedia((current) => new Map(current).set(asset.id, asset)); set(field.key, asset?.id ?? null); }} />;
        }
        const common = { label: field.label, required: field.required, hint: field.hint, error: errors[field.key]?.[0], value: str(values[field.key]) };
        if (field.kind === "textarea") return <TextArea key={field.key} {...common} maxLength={field.max} rows={4} placeholder={field.placeholder}
          onChange={(event) => set(field.key, event.target.value)} autoFocus={index === 0} />;
        if (field.kind === "select") return <Select key={field.key} {...common} onChange={(event) => set(field.key, event.target.value)}>
          {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</Select>;
        return <TextField key={field.key} {...common} maxLength={field.kind === "year" ? 4 : field.max} placeholder={field.placeholder}
          type={field.kind === "url" ? "url" : "text"} inputMode={field.kind === "year" ? "numeric" : undefined}
          onChange={(event) => set(field.key, event.target.value)} autoFocus={index === 0} />;
      })}
      <Toggle id={`${spec.resource}-visible`} label="Show on the site" hint="Switch off to keep it here without showing it." checked={visible} onChange={setVisible} />
      <div className="flex flex-wrap items-center gap-3">
        <BusyButton type="submit" className="ds-button ds-button-primary" busy={saving} busyText="Saving…">{row ? "Save" : `Add ${spec.noun}`}</BusyButton>
        <button type="button" className="ds-button ds-button-secondary" disabled={saving} onClick={onClose}>Cancel</button>
        {row && <button type="button" className="ds-button studio-danger-button ml-auto" disabled={saving} onClick={() => void onDelete(row)}>Delete</button>}
      </div>
    </form>
  </FormDialog>;
}
