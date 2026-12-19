"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Copy, GitMerge } from "lucide-react";
import { useConfirm } from "@/components/admin/ui/confirm";
import { TextArea, TextField } from "@/components/admin/ui/fields";
import { BusyButton, useBusyAction } from "@/components/admin/ui/busy-button";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { StatusChip } from "@/components/admin/status-chip";
import { useStudioToast } from "@/components/admin/studio-shell";
import { describeOrgUsage, duplicateGroups, mergeSummary, orgUsage, suggestKeep, totalUses, type CareerUsage } from "@/lib/career-tools";
import { StudioError, describeFieldErrors, studioRequest } from "@/lib/studio-client";

export type Organisation = { id: number; name: string; slug: string; website: string; description: string; status: string; publish_at: string | null; revision: number };

/**
 * Phase R9 part 2: Experience › Organisations. Every employer, school and issuer, how often each is used, possible
 * duplicates, and a merge tool (keep one; every job, education entry and credential moves to it; the others are
 * deleted). Organisations are still created from the job, education and credential forms.
 */
export function OrganisationsTab({ profile, onChanged }: { profile: number; onChanged: () => void }) {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const actions = useBusyAction();
  const [orgs, setOrgs] = useState<Organisation[]>([]);
  const [usage, setUsage] = useState<CareerUsage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [merging, setMerging] = useState<{ ids: number[]; keep: number } | null>(null);
  const [mergeError, setMergeError] = useState("");
  const [editing, setEditing] = useState<Organisation | null>(null);
  const [editError, setEditError] = useState("");

  const load = useCallback(async () => {
    try {
      const [list, counts] = await Promise.all([
        studioRequest<{ results: Organisation[] }>(`/api/studio/career-organizations?profile=${profile}`),
        studioRequest<CareerUsage>(`/api/studio/career-usage?profile=${profile}`).catch(() => null),
      ]);
      setOrgs(list.results); setUsage(counts); setError("");
      setSelected((current) => new Set([...current].filter((id) => list.results.some((org) => org.id === id))));
    } catch { setError("Unable to load the organisations. Check your connection and retry."); }
    finally { setLoading(false); }
  }, [profile]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const sorted = useMemo(() => [...orgs].sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id), [orgs]);
  const duplicates = useMemo(() => duplicateGroups(sorted), [sorted]);
  const byId = (id: number) => orgs.find((org) => org.id === id);

  function startMerge(ids: number[]) {
    const members = ids.map(byId).filter((org): org is Organisation => Boolean(org));
    if (members.length < 2) return;
    setMergeError(""); setMerging({ ids: members.map((org) => org.id), keep: suggestKeep(members, usage).id });
  }

  async function runMerge() {
    if (!merging) return;
    const keep = byId(merging.keep);
    const others = merging.ids.filter((id) => id !== merging.keep).map(byId).filter((org): org is Organisation => Boolean(org));
    if (!keep || !others.length) return;
    await actions.run("merge", async () => {
      try {
        const result = await studioRequest<{ moved: Record<string, number>; deleted: number; published: boolean }>("/api/studio/career/merge-organizations", "POST", {
          profile, keep: { id: keep.id, revision: keep.revision }, merge: others.map((org) => ({ id: org.id, revision: org.revision })) });
        const moved = Object.values(result.moved).reduce((sum, value) => sum + value, 0);
        setMerging(null); setSelected(new Set());
        toast(`Merged into “${keep.name}”. ${moved === 1 ? "1 entry" : `${moved} entries`} moved.`);
        setNotice(result.published ? `“${keep.name}” is now published, because one of the merged organisations was on your site.` : "");
        await load(); onChanged();
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) { setMergeError("One of these changed somewhere else. The list has been reloaded; check and try again."); void load(); }
        else setMergeError(reason instanceof StudioError && reason.fields ? describeFieldErrors(reason.fields) : reason instanceof Error ? reason.message : "Unable to merge.");
      }
    });
  }

  async function remove(org: Organisation) {
    const uses = orgUsage(usage, org.id);
    if (totalUses(uses)) { setNotice(`“${org.name}” is used by ${describeOrgUsage(uses).replaceAll(" · ", ", ")}. Merge it into another organisation instead, or change those entries first.`); return; }
    if (!await confirm({ title: `Delete “${org.name}”?`, description: "Nothing uses it. This cannot be undone.", confirmLabel: "Delete organisation", destructive: true })) return;
    await actions.run(`delete-${org.id}`, async () => {
      try {
        await studioRequest(`/api/studio/career-organizations/${org.id}`, "DELETE", { expected_revision: org.revision, permanent: true, confirm: true });
        toast("Organisation deleted."); await load(); onChanged();
      } catch (reason) { setNotice(reason instanceof Error ? reason.message : "Unable to delete this organisation."); void load(); }
    });
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    if (!editing.name.trim()) { setEditError("Enter a name."); return; }
    await actions.run("save-edit", async () => {
      try {
        await studioRequest(`/api/studio/career-organizations/${editing.id}`, "PATCH", {
          name: editing.name.trim(), website: editing.website.trim(), description: editing.description, expected_revision: editing.revision });
        setEditing(null); toast("Organisation saved."); await load(); onChanged();
      } catch (reason) {
        setEditError(reason instanceof StudioError && reason.status === 409 ? "This changed somewhere else. Close this popup; the list has been reloaded."
          : reason instanceof StudioError && reason.fields ? describeFieldErrors(reason.fields) : reason instanceof Error ? reason.message : "Unable to save.");
        if (reason instanceof StudioError && reason.status === 409) void load();
      }
    });
  }

  const toggle = (id: number, on: boolean) => setSelected((current) => { const next = new Set(current); if (on) next.add(id); else next.delete(id); return next; });
  const keep = merging ? byId(merging.keep) : undefined;
  const others = merging ? merging.ids.filter((id) => id !== merging.keep).map((id) => ({ id })) : [];

  if (loading) return <p role="status">Loading the organisations…</p>;
  return <div className="grid gap-6">
    {error && <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void load()}>Retry</button></div>}
    {notice && <p role="status" className="ds-card text-sm">{notice}</p>}

    {duplicates.length > 0 && <section className="org-duplicates" aria-labelledby="org-duplicates-heading">
      <h2 id="org-duplicates-heading" className="flex items-center gap-2 font-semibold"><Copy size={18} aria-hidden="true" />
        {duplicates.length === 1 ? "1 possible duplicate" : `${duplicates.length} possible duplicates`}</h2>
      <p className="ds-muted text-sm">These names look like the same organisation. Merge them so every entry uses one name.</p>
      <ul className="grid gap-2">{duplicates.map((group) => <li key={group.map((org) => org.id).join("-")} className="org-duplicate-row">
        <span>{group.map((org) => org.name).join(" · ")}</span>
        <button type="button" className="ds-button ds-button-secondary studio-small-button" onClick={() => startMerge(group.map((org) => org.id))}>
          Review and merge<span className="sr-only"> {group.map((org) => org.name).join(", ")}</span></button>
      </li>)}</ul>
    </section>}

    <section className="ds-card grid gap-4" aria-labelledby="org-list-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 id="org-list-heading" className="text-xl font-semibold">Organisations</h2>
          <p className="ds-muted text-sm">Employers, schools and issuers. New ones are added from the Jobs, Education and Credentials forms.</p></div>
        <button type="button" className="ds-button ds-button-primary inline-flex items-center gap-2" disabled={selected.size < 2} onClick={() => startMerge([...selected])}>
          <GitMerge size={16} aria-hidden="true" /> Merge selected{selected.size ? ` (${selected.size})` : ""}</button>
      </div>
      {sorted.length === 0 ? <p className="ds-muted">No organisations yet. They appear here when you add a job, education entry or credential.</p> :
        <ul className="org-list">{sorted.map((org) => {
          const uses = orgUsage(usage, org.id);
          return <li key={org.id} className="org-row">
            <input type="checkbox" aria-label={`Select ${org.name}`} checked={selected.has(org.id)} onChange={(event) => toggle(org.id, event.target.checked)} />
            <div className="min-w-0">
              <p className="font-medium">{org.name}</p>
              <p className="ds-muted text-xs">{describeOrgUsage(uses)}{org.website ? ` · ${org.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}` : ""}</p>
            </div>
            <StatusChip status={org.status} publishAt={org.publish_at} />
            <span className="flex gap-2">
              <button type="button" className="ds-button ds-button-secondary studio-small-button" disabled={actions.busy} onClick={() => { setEditError(""); setEditing(org); }}>Edit<span className="sr-only"> {org.name}</span></button>
              <BusyButton className="ds-button ds-button-secondary studio-small-button text-danger" busy={actions.pending === `delete-${org.id}`} busyText="Deleting…" disabled={actions.busy}
                onClick={() => void remove(org)}>Delete<span className="sr-only"> {org.name}</span></BusyButton>
            </span>
          </li>;
        })}</ul>}
    </section>

    <FormDialog open={merging !== null} title="Merge organisations" error={mergeError} onRequestClose={() => setMerging(null)}>
      {merging && <form className="flex flex-col gap-4" aria-label="Merge organisations" onSubmit={(event) => { event.preventDefault(); void runMerge(); }}>
        <fieldset className="grid gap-2">
          <legend className="ds-label">Which one do you keep?</legend>
          <p className="ds-muted text-xs">Its name is used everywhere. A missing website or description is taken from the others.</p>
          {merging.ids.map(byId).filter((org): org is Organisation => Boolean(org)).map((org) => <label key={org.id} className="org-merge-choice">
            <input type="radio" name="merge-keep" checked={merging.keep === org.id} onChange={() => setMerging({ ...merging, keep: org.id })} />
            <span><span className="font-medium">{org.name}</span><span className="ds-muted block text-xs">{describeOrgUsage(orgUsage(usage, org.id))}</span></span>
          </label>)}
        </fieldset>
        {keep && <p className="text-sm">{mergeSummary(keep.name, others, usage)}</p>}
        <div className="studio-dialog-actions">
          <button type="button" className="ds-button ds-button-secondary" onClick={() => setMerging(null)} disabled={actions.busy}>Cancel</button>
          <BusyButton type="submit" className="ds-button ds-button-primary" busy={actions.pending === "merge"} busyText="Merging…">Merge into “{keep?.name}”</BusyButton>
        </div>
      </form>}
    </FormDialog>

    <FormDialog open={editing !== null} title="Edit organisation" error={editError} onRequestClose={() => setEditing(null)}>
      {editing && <form className="flex flex-col gap-4" aria-label="Edit organisation" onSubmit={(event) => void saveEdit(event)}>
        <TextField label="Name" required maxLength={200} value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} />
        <TextField label="Website" type="url" maxLength={500} value={editing.website} onChange={(event) => setEditing({ ...editing, website: event.target.value })} />
        <TextArea label="Description" hint="Optional. A line about what the organisation does." value={editing.description} onChange={(event) => setEditing({ ...editing, description: event.target.value })} />
        <div className="studio-dialog-actions">
          <button type="button" className="ds-button ds-button-secondary" onClick={() => setEditing(null)} disabled={actions.busy}>Cancel</button>
          <BusyButton type="submit" className="ds-button ds-button-primary" busy={actions.pending === "save-edit"} busyText="Saving…">Save</BusyButton>
        </div>
      </form>}
    </FormDialog>
  </div>;
}
