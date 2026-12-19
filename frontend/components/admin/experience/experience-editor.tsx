"use client";

import { useEffect, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { DateWithPrecision, TextArea, TextField, Select, Toggle, type DateValue } from "@/components/admin/ui/fields";
import { ImageField } from "@/components/admin/ui/image-field";
import { MoreOptions } from "@/components/admin/ui/more-options";
import { EditorShell } from "@/components/admin/ui/editor-shell";
import { BusyButton, useBusyAction } from "@/components/admin/ui/busy-button";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import type { MediaAsset } from "@/components/admin/media-library";
import { useStudioToast } from "@/components/admin/studio-shell";
import { StatusChip } from "@/components/admin/status-chip";
import { OrganisationsTab } from "@/components/admin/experience/organisations-tab";
import { CredentialBulkUpload } from "@/components/admin/experience/credential-bulk-upload";
import { SkillsBoard } from "@/components/admin/experience/skills-board";
import { useStoredChoice } from "@/lib/studio-mode";
import type { CareerUsage } from "@/lib/career-tools";
import { Columns3, List } from "lucide-react";
import { SkillChips, byLetter, byName } from "@/components/admin/ui/skill-chips";
import { studioRequest, StudioError, describeFieldErrors } from "@/lib/studio-client";
import { slugify, uniqueSlug } from "@/lib/slug";
import { toLocalDateTime, toUtcDateTime } from "@/lib/dates";

/**
 * Experience: five tabs. Organisations are created inline from the combobox; the Organisations tab (phase R9) lists
 * them with their usage, finds duplicates and merges them.
 */
export type Tab = "jobs" | "education" | "skills" | "credentials" | "organisations";
const TABS: { key: Tab; label: string }[] = [
  { key: "jobs", label: "Jobs" }, { key: "education", label: "Education" },
  { key: "skills", label: "Skills" }, { key: "credentials", label: "Credentials" }, { key: "organisations", label: "Organisations" },
];
type EntryTab = Exclude<Tab, "skills" | "organisations">;
const RESOURCE: Record<EntryTab, string> = { jobs: "experiences", education: "education", credentials: "credentials" };
const isEntryTab = (tab: Tab): tab is EntryTab => tab !== "skills" && tab !== "organisations";
const EMPLOYMENT = ["Founder", "Co-Founder", "Administrator", "Full-time", "Part-time", "Contract", "Freelance", "Internship", "Volunteer"];

export type Row = { id: number; revision: number; [key: string]: unknown };
type Org = { id: number; name: string };
type Choice = { id: number; name: string };
/** A skill or group as the API returns it (a group has no `group`). */
type Item = Choice & { group?: number; revision: number; is_featured?: boolean };
export type Form = Record<string, unknown>;

const text = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));
const lines = (value: unknown) => (Array.isArray(value) ? value.map(String).join("\n") : "");
const toLines = (value: string) => value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
const nullableNumber = (value: unknown) => (typeof value === "number" ? value : null);

/** The date fields stored as start_precision/start_year/... as one DateValue. */
export function dateOf(form: Form, prefix: string): DateValue {
  const precision = text(form[`${prefix}_precision`]) as DateValue["precision"];
  return { precision, year: nullableNumber(form[`${prefix}_year`]), month: nullableNumber(form[`${prefix}_month`]), day: nullableNumber(form[`${prefix}_day`]) };
}
function withDate(form: Form, prefix: string, value: DateValue): Form {
  return { ...form, [`${prefix}_precision`]: value.precision, [`${prefix}_year`]: value.year, [`${prefix}_month`]: value.month, [`${prefix}_day`]: value.day };
}

export function emptyForm(tab: Tab): Form {
  if (tab === "credentials") return { title: "", verification_status: "unverified", verified_url: "", description: "", achievements: [], skills: [], media_asset_id: null, status: "draft", publish_local: "", ...blankDates("issued"), ...blankDates("expires") };
  if (tab === "education") return { degree: "", field_of_study: "", location: "", summary: "", achievements: [], is_current: false, slug: "", status: "draft", publish_local: "", ...blankDates("start"), ...blankDates("end") };
  return { role: "", employment_type: "", location: "", summary: "", achievements: [], skills: [], is_current: false, is_confidential: false, confidential_note: "", slug: "", verified_url: "", status: "draft", publish_local: "", ...blankDates("start"), ...blankDates("end") };
}
function blankDates(prefix: string): Form {
  return { [`${prefix}_precision`]: "", [`${prefix}_year`]: null, [`${prefix}_month`]: null, [`${prefix}_day`]: null };
}
export function asForm(row: Row): Form {
  const form: Form = { ...row, achievements: Array.isArray(row.achievements) ? row.achievements : [], skills: Array.isArray(row.skills) ? row.skills : [] };
  form.publish_local = toLocalDateTime(typeof row.publish_at === "string" ? row.publish_at : null);
  form.organization_name = text(row.organization_name) || "";
  // The API reports the certificate image as attached_media_id; the form field is media_asset_id.
  if (typeof row.attached_media_id === "number") form.media_asset_id = row.attached_media_id;
  return form;
}

/** A combobox: type to filter the existing organisations, or type a new name and it is created on save. */
export function OrganisationCombobox({ id, label, value, onChange, orgs, hint, error }: {
  id: string; label: string; value: string; onChange: (next: string) => void; orgs: Org[]; hint: string; error?: string;
}) {
  const matches = orgs.filter((org) => value.trim() && org.name.toLowerCase().includes(value.trim().toLowerCase())).slice(0, 6);
  const exact = orgs.some((org) => org.name.toLowerCase() === value.trim().toLowerCase());
  return <div className="grid gap-2">
    <TextField id={id} label={label} hint={hint} error={error} value={value} onChange={(event) => onChange(event.target.value)} autoComplete="off"
      aria-autocomplete="list" aria-controls={`${id}-options`} />
    {matches.length > 0 && <ul id={`${id}-options`} role="listbox" aria-label={`${label} matches`} className="flex flex-wrap gap-2">
      {matches.map((org) => <li key={org.id}><button type="button" role="option" aria-selected={org.name === value} className="ds-button ds-button-secondary"
        onClick={() => onChange(org.name)}>{org.name}</button></li>)}
    </ul>}
    {value.trim() && !exact && <p className="ds-muted text-sm">&ldquo;{value.trim()}&rdquo; is new. It will be created when you save.</p>}
  </div>;
}

/** The id of the organisation with this name: from the list, from the server, or newly created (published). */
export async function resolveOrganisation(profile: number, name: string, orgs: Org[]): Promise<number | null> {
  const clean = name.trim();
  if (!clean) return null;
  const key = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
  const match = (list: (Org & { slug?: string })[]) => list.find((org) => key(org.name) === key(clean));
  const known = match(orgs);
  if (known) return known.id;
  // The list on screen can be out of date (an earlier save may have created this organisation and then failed).
  const fresh = (await studioRequest<{ results: (Org & { slug?: string })[] }>(`/api/studio/career-organizations?profile=${profile}`)).results;
  const found = match(fresh);
  if (found) return found.id;
  const created = await studioRequest<Org>("/api/studio/career-organizations", "POST", {
    profile, name: clean, slug: uniqueSlug(slugify(clean).slice(0, 110) || "organisation", fresh.map((org) => org.slug ?? "")), status: "published",
  });
  return created.id;
}

const yearOf = (row: Row, prefix: string) => (typeof row[`${prefix}_year`] === "number" ? row[`${prefix}_year`] as number : null);

/** "2019 – now" or "2016 – 2019" for a job or education entry; the issue year for a credential. */
function entryLine(row: Row, tab: Tab, orgs: Org[]): string {
  if (tab === "credentials") {
    const issuer = orgs.find((org) => org.id === row.organization)?.name ?? text(row.issuer_name);
    return [issuer, yearOf(row, "issued")].filter(Boolean).join(" · ");
  }
  const start = yearOf(row, "start");
  const range = start ? `${start} – ${row.is_current === true ? "now" : yearOf(row, "end") ?? ""}`.trim() : "";
  if (tab === "education") return [orgs.find((org) => org.id === row.organization)?.name ?? text(row.organization_name), range].filter(Boolean).join(" · ");
  return range;
}

/** Jobs by organisation (current or most recent first); other tabs as one group, newest first. */
export function groupEntries(rows: Row[], tab: Tab, orgs: Org[]): { key: string; name: string; rows: Row[] }[] {
  const recency = (row: Row) => (row.is_current === true ? 10000 : 0) + (yearOf(row, "end") ?? yearOf(row, "start") ?? yearOf(row, "issued") ?? 0);
  const newest = (list: Row[]) => [...list].sort((a, b) => recency(b) - recency(a) || b.id - a.id);
  if (tab !== "jobs") return [{ key: "all", name: "", rows: newest(rows) }];
  const groups = new Map<string, { key: string; name: string; rows: Row[] }>();
  for (const row of rows) {
    const name = orgs.find((org) => org.id === row.organization)?.name ?? text(row.organization_name);
    const key = typeof row.organization === "number" ? `org-${row.organization}` : `name-${name.toLowerCase()}`;
    const group = groups.get(key) ?? { key, name, rows: [] };
    group.rows.push(row); groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({ ...group, rows: newest(group.rows) }))
    .sort((a, b) => recency(b.rows[0]) - recency(a.rows[0]) || a.name.localeCompare(b.name));
}

function endpointFor(tab: Tab): string {
  return isEntryTab(tab) ? `/api/studio/career-${RESOURCE[tab]}` : "";
}

type Loaded = { orgs: Org[]; groups: Choice[]; skills: Choice[]; media: Map<number, MediaAsset>; rows: Row[] };
async function fetchAll(profile: number, tab: Tab): Promise<Loaded> {
  const [orgData, groupData, skillData, media] = await Promise.all([
    studioRequest<{ results: Org[] }>(`/api/studio/career-organizations?profile=${profile}`),
    studioRequest<{ results: Choice[] }>(`/api/studio/career-skill-groups?profile=${profile}`),
    studioRequest<{ results: Choice[] }>(`/api/studio/career-skills?profile=${profile}`),
    loadMediaIndex().catch(() => new Map<number, MediaAsset>()),
  ]);
  const rows = !isEntryTab(tab) ? [] : (await studioRequest<{ results: Row[] }>(`${endpointFor(tab)}?profile=${profile}`)).results;
  return { orgs: orgData.results, groups: groupData.results, skills: skillData.results, media, rows };
}

export function ExperienceEditor({ id }: { id: string }) {
  return <ConfirmProvider><ExperienceBody id={id} /></ConfirmProvider>;
}

function ExperienceBody({ id }: { id: string }) {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const requested = searchParams.get("tab");
  const tab: Tab = TABS.some((item) => item.key === requested) ? (requested as Tab) : "jobs";
  const profile = Number(id);

  const [rows, setRows] = useState<Row[]>([]);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [groups, setGroups] = useState<Choice[]>([]);
  const [skills, setSkills] = useState<Choice[]>([]);
  const [media, setMedia] = useState<Map<number, MediaAsset>>(new Map());
  const [selected, setSelected] = useState<Row | null>(null);
  const [form, setForm] = useState<Form>(emptyForm(tab));
  const [initial, setInitial] = useState<Form>(emptyForm(tab));
  const [orgName, setOrgName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const actions = useBusyAction();
  const [conflict, setConflict] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const dirty = JSON.stringify({ ...form, orgName }) !== JSON.stringify({ ...initial, orgName: initial.organization_name ?? "" });
  const endpoint = endpointFor(tab);

  async function loadAll() {
    try {
      const data = await fetchAll(profile, tab);
      setOrgs(data.orgs); setGroups(data.groups); setSkills(data.skills); setMedia(data.media); setRows(data.rows);
      setError("");
    } catch { setError("Unable to load this content. Check your connection and retry."); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    let active = true;
    fetchAll(profile, tab)
      .then((data) => {
        if (!active) return;
        setOrgs(data.orgs); setGroups(data.groups); setSkills(data.skills); setMedia(data.media); setRows(data.rows); setError("");
      })
      .catch(() => { if (active) setError("Unable to load this content. Check your connection and retry."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [profile, tab]);


  async function setTab(next: Tab) {
    if (next === tab) return;
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    setSelected(null); setForm(emptyForm(next)); setInitial(emptyForm(next)); setOrgName(""); setError(""); setMessage(""); setEditorOpen(false);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }
  /** `organisation`: a new entry starts with this organisation filled in ("Add another role here"). */
  async function pick(row: Row | null, openEditor = true, organisation = "") {
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    const next = row ? asForm(row) : { ...emptyForm(tab), ...(organisation ? { organization_name: organisation } : {}) };
    // A linked organisation arrives as an id, so look up its name for the box (a blank box would unlink it on save).
    if (row) next.organization_name = orgs.find((org) => org.id === row.organization)?.name ?? (text(row.organization_name) || text(row.issuer_name));
    setSelected(row); setForm(next); setInitial(next); setOrgName(text(next.organization_name)); setError(""); setMessage("");
    setEditorOpen(openEditor);
  }
  /** Closing the editor asks before it discards unsaved changes. */
  async function closeEditor() {
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    setForm(initial); setOrgName(text(initial.organization_name)); setError(""); setEditorOpen(false);
  }

  /** mode: "draft" keeps the entry unpublished, "publish" makes it live, "unpublish" takes it down, "keep" leaves status as it is. */
  async function save(mode: "draft" | "publish" | "unpublish" | "keep", event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const publish = mode === "publish";
    setSaving(true); setError(""); setMessage(""); setErrors({});
    try {
      const organization = !isEntryTab(tab) ? null : await resolveOrganisation(profile, orgName, orgs);
      const payload: Form = {
        ...form,
        ...(tab === "jobs" ? { organization, organization_name: "" } : {}),
        ...(tab === "education" ? { organization, organization_name: "" } : {}),
        ...(tab === "credentials" ? { organization, issuer_name: "" } : {}),
        // A generated slug must not repeat another entry's (two "Founder" roles). A typed one is kept as it is.
        slug: text(form.slug) || uniqueSlug(slugify(text(form.role) || text(form.degree) || text(form.title)).slice(0, 110),
          rows.filter((row) => row.id !== selected?.id).map((row) => text(row.slug))),
        status: mode === "publish" ? "published" : mode === "unpublish" || (mode === "draft" && !selected) ? "draft" : text(form.status) || "draft",
        publish_at: toUtcDateTime(text(form.publish_local), selected && typeof selected.publish_at === "string" ? selected.publish_at : null),
      };
      delete payload.publish_local;
      if (tab === "credentials") payload.verification_status = text(form.verification_status) || "unverified";
      if (selected) {
        payload.expected_revision = selected.revision;
        // The entry's profile is fixed; the API rejects any PATCH that carries it.
        delete payload.profile;
      } else payload.profile = profile;
      const result = selected
        ? await studioRequest<Row>(`${endpoint}/${selected.id}`, "PATCH", payload)
        : await studioRequest<Row>(endpoint, "POST", payload);
      const saved = { ...asForm(result), organization_name: orgName };
      setSelected(result); setForm(saved); setInitial(saved);
      setMessage(publish ? "Published. It shows on the public site when the profile is published and due." : mode === "unpublish" ? "Unpublished." : "Saved.");
      toast("Experience saved.");
      setEditorOpen(false);
      await loadAll();
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setConflict(true);
      else if (reason instanceof StudioError && reason.fields && Object.keys(reason.fields).length) { setErrors(reason.fields); setError(describeFieldErrors(reason.fields)); }
      else setError(reason instanceof Error ? reason.message : "Unable to save this entry.");
    } finally { setSaving(false); }
  }
  async function remove(row: Row) {
    if (!await confirm({ title: "Delete this entry? This cannot be undone.", confirmLabel: "Delete", destructive: true })) return;
    await actions.run(`delete-${row.id}`, async () => {
      try {
        await studioRequest(`${endpoint}/${row.id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
        if (selected?.id === row.id) await pick(null, false);
        toast("Entry deleted."); await loadAll();
      } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete this entry."); }
    });
  }

  const set = (key: string, value: unknown) => setForm((current) => ({ ...current, [key]: value }));
  const label = (row: Row) => text(row.role) || text(row.degree) || text(row.title) || `Entry ${row.id}`;
  const verified = text(form.verification_status) === "verified";

  return <div className="grid gap-7">
    <header><h1 className="text-3xl font-semibold">Experience</h1>
      <p className="ds-muted mt-2">Jobs, education, skills and credentials. Content is private until you publish it and the profile is published.</p></header>
    <div className="ds-tabs" role="tablist" aria-label="Experience sections">
      {TABS.map((item) => <button key={item.key} type="button" role="tab" id={`exp-tab-${item.key}`} aria-selected={tab === item.key} aria-controls="exp-panel"
        className="ds-tab" data-studio-navigation onClick={() => void setTab(item.key)}>{item.label}</button>)}
    </div>
    {error && !editorOpen && <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void loadAll()}>Retry</button></div>}
    {message && <p role="status" className="ds-card text-sm">{message}</p>}
    <div id="exp-panel" role="tabpanel" aria-labelledby={`exp-tab-${tab}`} className="grid gap-6">
      {tab === "organisations" ? <OrganisationsTab profile={profile} onChanged={() => void loadAll()} />
        : tab === "skills"
        ? <SkillsTab profile={profile} groups={groups} skills={skills} onReplace={(nextGroups, nextSkills) => { setGroups(nextGroups); setSkills(nextSkills); }} />
        : <>
          <section className="ds-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">{TABS.find((item) => item.key === tab)?.label} entries</h2>
              <button type="button" className="ds-button ds-button-secondary" onClick={() => void pick(null)}>New entry</button>
            </div>
            {loading ? <p role="status" className="mt-4">Loading…</p> : !rows.length ? <p className="ds-muted mt-4">No entries yet.</p> :
              // Phase R9: jobs are grouped under their organisation, newest first, with "Add another role here".
              <div className="mt-4 grid gap-5">{groupEntries(rows, tab, orgs).map((group) => <section key={group.key} aria-label={group.name || "No organisation"} className="exp-group">
                {tab === "jobs" && <div className="exp-group-head">
                  <h3 className="font-semibold">{group.name || <span className="ds-muted">No organisation</span>}<span className="ds-muted text-sm font-normal"> · {group.rows.length} {group.rows.length === 1 ? "role" : "roles"}</span></h3>
                  {group.name && <button type="button" className="ds-link text-sm" onClick={() => void pick(null, true, group.name)}>+ Add another role here<span className="sr-only"> at {group.name}</span></button>}
                </div>}
                <ul className="exp-rows">{group.rows.map((row) => <li key={row.id} className="exp-row">
                  <div className="min-w-0"><button type="button" className="ds-link text-left" onClick={() => void pick(row)}>{label(row)}</button>
                    {entryLine(row, tab, orgs) && <p className="ds-muted text-xs">{entryLine(row, tab, orgs)}</p>}</div>
                  <StatusChip status={text(row.status) || "draft"} publishAt={typeof row.publish_at === "string" ? row.publish_at : null} />
                  <BusyButton className="ds-link text-sm" aria-label={`Delete entry ${row.id}`} busy={actions.pending === `delete-${row.id}`} busyText="Deleting…"
                    disabled={actions.busy} onClick={() => void remove(row)}>Delete</BusyButton>
                </li>)}</ul>
              </section>)}</div>}
          </section>
          <FormDialog wide open={editorOpen} error={error} title={selected ? label(selected) : "New entry"} onRequestClose={() => void closeEditor()}>
            <EditorShell title={selected ? label(selected) : "New entry"} status={text(form.status) || "draft"} publishAt={typeof selected?.publish_at === "string" ? selected.publish_at : null}
              dirty={dirty} busy={saving} actions={{ saveDraft: () => void save("draft"), publish: () => void save("publish"),
                unpublish: () => void save("unpublish"), viewOnSite: tab === "credentials" ? "/experience#credentials" : "/experience" }}>
            <form onSubmit={(event) => void save("keep", event)} className="grid gap-5" noValidate>
              {tab === "jobs" && <>
                <OrganisationCombobox id="exp-org" label="Organisation" value={orgName} onChange={setOrgName} orgs={orgs} hint="Pick an existing organisation or type a new one." error={errors.organization?.[0]} />
                <TextField label="Role" required value={text(form.role)} error={errors.role?.[0]} onChange={(e) => set("role", e.target.value)} />
                <Select label="Employment type" value={text(form.employment_type)} onChange={(e) => set("employment_type", e.target.value)}>
                  <option value="">Not stated</option>{EMPLOYMENT.map((item) => <option key={item} value={item}>{item}</option>)}</Select>
                <DateWithPrecision label="Start" value={dateOf(form, "start")} onChange={(value) => setForm((c) => withDate(c, "start", value))} />
                <Toggle id="exp-current" label="I work here now" checked={form.is_current === true} onChange={(value) => set("is_current", value)} />
                {form.is_current !== true && <DateWithPrecision label="End" value={dateOf(form, "end")} onChange={(value) => setForm((c) => withDate(c, "end", value))} />}
                <TextArea label="Summary" value={text(form.summary)} onChange={(e) => set("summary", e.target.value)} />
                <TextArea label="Highlights (one per line)" value={lines(form.achievements)} onChange={(e) => set("achievements", toLines(e.target.value))} />
                <SkillChips skills={skills} value={Array.isArray(form.skills) ? form.skills as number[] : []} onChange={(ids) => set("skills", ids)} profile={profile} groups={groups} onCreated={(skill, group) => { if (group) setGroups((current) => current.some((item) => item.id === group.id) ? current : [...current, group]); setSkills((current) => current.some((item) => item.id === skill.id) ? current : [...current, skill]); }} />
              </>}
              {tab === "education" && <>
                <OrganisationCombobox id="exp-org" label="Institution" value={orgName} onChange={setOrgName} orgs={orgs} hint="Pick an existing institution or type a new one." />
                <TextField label="Qualification" value={text(form.degree)} onChange={(e) => set("degree", e.target.value)} />
                <TextField label="Field of study" value={text(form.field_of_study)} onChange={(e) => set("field_of_study", e.target.value)} />
                <DateWithPrecision label="Start" value={dateOf(form, "start")} onChange={(value) => setForm((c) => withDate(c, "start", value))} />
                <Toggle id="exp-current" label="Currently studying" checked={form.is_current === true} onChange={(value) => set("is_current", value)} />
                {form.is_current !== true && <DateWithPrecision label="End" value={dateOf(form, "end")} onChange={(value) => setForm((c) => withDate(c, "end", value))} />}
                <TextArea label="Notes" value={text(form.summary)} onChange={(e) => set("summary", e.target.value)} />
              </>}
              {tab === "credentials" && <>
                <OrganisationCombobox id="exp-org" label="Issuer" value={orgName} onChange={setOrgName} orgs={orgs} hint="Pick an existing issuer or type a new one." />
                <TextField label="Credential name" value={text(form.title)} error={errors.title?.[0]} onChange={(e) => set("title", e.target.value)} />
                <DateWithPrecision label="Issued" value={dateOf(form, "issued")} onChange={(value) => setForm((c) => withDate(c, "issued", value))} />
                <ImageField id="exp-credential-image" label="Certificate image" value={typeof form.media_asset_id === "number" ? media.get(form.media_asset_id) ?? null : null}
                  onChange={(asset) => { if (asset) setMedia((current) => new Map(current).set(asset.id, asset)); set("media_asset_id", asset?.id ?? null); }} hint="Public credentials need a ready public image." />
                <TextField label="Verification URL" value={text(form.verified_url)} error={errors.verified_url?.[0]} onChange={(e) => set("verified_url", e.target.value)} />
                <Toggle id="exp-verified" label="Verified" checked={verified} hint="Unverified links are hidden from the public site."
                  onChange={(value) => set("verification_status", value ? "verified" : "unverified")} />
                <SkillChips skills={skills} value={Array.isArray(form.skills) ? form.skills as number[] : []} onChange={(ids) => set("skills", ids)} profile={profile} groups={groups} onCreated={(skill, group) => { if (group) setGroups((current) => current.some((item) => item.id === group.id) ? current : [...current, group]); setSkills((current) => current.some((item) => item.id === skill.id) ? current : [...current, skill]); }} />
                <MoreOptions label="More options">
                  <TextField label="Credential ID" value={text(form.credential_id)} onChange={(e) => set("credential_id", e.target.value)} />
                  <TextField label="Type" value={text(form.credential_type)} onChange={(e) => set("credential_type", e.target.value)} />
                  <TextArea label="Description" value={text(form.description)} onChange={(e) => set("description", e.target.value)} />
                  <DateWithPrecision label="Expires" value={dateOf(form, "expires")} onChange={(value) => setForm((c) => withDate(c, "expires", value))} />
                  <TextField label="Slug" hint="Leave empty to make one from the name." value={text(form.slug)} onChange={(e) => set("slug", e.target.value)} />
                </MoreOptions>
              </>}
              {tab === "jobs" && <MoreOptions label="More options">
                <Toggle id="exp-confidential" label="Confidential: redact identifying details publicly" checked={form.is_confidential === true} onChange={(value) => set("is_confidential", value)} />
                <TextArea label="Private source note" hint="Never included in public responses." value={text(form.confidential_note)} onChange={(e) => set("confidential_note", e.target.value)} />
                <TextField label="Slug" hint="Leave empty to make one from the role." value={text(form.slug)} onChange={(e) => set("slug", e.target.value)} />
                <TextField label="Location" value={text(form.location)} onChange={(e) => set("location", e.target.value)} />
                <TextField label="Verified URL" value={text(form.verified_url)} onChange={(e) => set("verified_url", e.target.value)} />
              </MoreOptions>}
              {tab === "education" && <MoreOptions label="More options">
                <TextField label="Slug" hint="Leave empty to make one from the qualification." value={text(form.slug)} onChange={(e) => set("slug", e.target.value)} />
                <TextField label="Location" value={text(form.location)} onChange={(e) => set("location", e.target.value)} />
                <TextArea label="Achievements (one per line)" value={lines(form.achievements)} onChange={(e) => set("achievements", toLines(e.target.value))} />
                <TextField label="Verified URL" value={text(form.verified_url)} onChange={(e) => set("verified_url", e.target.value)} />
              </MoreOptions>}
              <TextField label="Publish at (optional)" type="datetime-local" value={text(form.publish_local)} onChange={(e) => set("publish_local", e.target.value)} />
            </form>
            </EditorShell>
          </FormDialog>
        </>}
    </div>
    {tab === "credentials" && <CredentialBulkUpload profile={profile} orgs={orgs} existingSlugs={rows.map((row) => text(row.slug))}
      resolveIssuer={(name) => resolveOrganisation(profile, name, orgs)} onDone={loadAll} />}
    {tab === "credentials" && <CredentialImport profile={profile} onDone={loadAll} onError={setError} onMessage={setMessage} />}
    <ConflictDialog open={conflict} unsaved={form} onReload={() => { setConflict(false); void loadAll(); }} onClose={() => setConflict(false)} />
  </div>;
}

function SkillsTab({ profile, groups, skills, onReplace }: {
  profile: number; groups: Choice[]; skills: Choice[]; onReplace: (groups: Choice[], skills: Choice[]) => void;
}) {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const actions = useBusyAction();
  const [groupName, setGroupName] = useState("");
  const [skillName, setSkillName] = useState<Record<number, string>>({});
  /** A problem shown inside the card: for the whole section (id 0) or beside one group. */
  const [notice, setNotice] = useState<{ group: number; text: string } | null>(null);
  /** The group or skill being edited, with its form values. */
  const [editing, setEditing] = useState<{ kind: "group" | "skill"; item: Item; name: string; group: number } | null>(null);
  const [editError, setEditError] = useState("");
  const allGroups = groups as Item[];
  const allSkills = skills as Item[];
  // Phase R9: the board (groups as columns) or the A–Z list; usage counts for the cards.
  const [view, setView] = useStoredChoice("studio:skills-view", "board", ["board", "list"] as const);
  const [usage, setUsage] = useState<CareerUsage | null>(null);
  useEffect(() => {
    let active = true;
    studioRequest<CareerUsage>(`/api/studio/career-usage?profile=${profile}`).then((value) => { if (active) setUsage(value); }).catch(() => {});
    return () => { active = false; };
  }, [profile]);
  const route = (kind: "group" | "skill") => `/api/studio/career-${kind === "group" ? "skill-groups" : "skills"}`;
  const failure = (reason: unknown, fallback: string) => (reason instanceof StudioError && reason.fields ? describeFieldErrors(reason.fields) : "") ||
    (reason instanceof Error ? reason.message : fallback);

  /** Reloads only groups and skills (not the whole Experience screen), so the list catches up quickly. */
  async function refresh() {
    try {
      const [g, k] = await Promise.all([
        studioRequest<{ results: Item[] }>(`${route("group")}?profile=${profile}`),
        studioRequest<{ results: Item[] }>(`${route("skill")}?profile=${profile}`),
      ]);
      onReplace(g.results, k.results);
    } catch { setNotice({ group: 0, text: "Saved, but the list could not be reloaded. Refresh the page." }); }
  }

  async function addGroup(event: FormEvent) {
    event.preventDefault();
    const name = groupName.trim();
    if (!name) return;
    setNotice(null);
    await actions.run("add-group", async () => {
      try {
        const slug = uniqueSlug(slugify(name).slice(0, 110) || "group", allGroups.map((item) => text((item as Item & { slug?: string }).slug)));
        const created = await studioRequest<Item>(route("group"), "POST", { profile, name, slug, position: groups.length });
        onReplace([...allGroups, created], allSkills); setGroupName(""); toast("Group added."); void refresh();
      } catch (reason) { setNotice({ group: 0, text: failure(reason, "Unable to add the group.") }); }
    });
  }
  async function addSkill(group: Item, event: FormEvent) {
    event.preventDefault();
    const name = (skillName[group.id] ?? "").trim();
    if (!name) return;
    setNotice(null);
    await actions.run(`add-skill-${group.id}`, async () => {
      try {
        const slug = uniqueSlug(slugify(name).slice(0, 110) || "skill", allSkills.map((item) => text((item as Item & { slug?: string }).slug)));
        const created = await studioRequest<Item>(route("skill"), "POST", { profile, group: group.id, name, slug, position: skills.length });
        onReplace(allGroups, [...allSkills, created]); setSkillName({ ...skillName, [group.id]: "" }); toast("Skill added."); void refresh();
      } catch (reason) { setNotice({ group: group.id, text: failure(reason, "Unable to add the skill.") }); }
    });
  }
  /** Moves a skill to another group (the board's drag and drop, or ⋯ › Move to). */
  async function moveSkill(skill: Item, group: Item) {
    setNotice(null);
    await actions.run(`move-${skill.id}`, async () => {
      try {
        const saved = await studioRequest<Item>(`${route("skill")}/${skill.id}`, "PATCH", { group: group.id, expected_revision: skill.revision });
        onReplace(allGroups, allSkills.map((k) => (k.id === saved.id ? saved : k)));
        toast(`“${skill.name}” moved to ${group.name}.`);
      } catch (reason) { setNotice({ group: group.id, text: failure(reason, "Unable to move the skill.") }); void refresh(); }
    });
  }
  async function toggleFeatured(skill: Item) {
    setNotice(null);
    await actions.run(`feature-${skill.id}`, async () => {
      try {
        const saved = await studioRequest<Item>(`${route("skill")}/${skill.id}`, "PATCH", { is_featured: !skill.is_featured, expected_revision: skill.revision });
        onReplace(allGroups, allSkills.map((k) => (k.id === saved.id ? saved : k)));
        toast(saved.is_featured ? `“${skill.name}” is featured.` : `“${skill.name}” is no longer featured.`);
      } catch (reason) { setNotice({ group: skill.group ?? 0, text: failure(reason, "Unable to change this skill.") }); void refresh(); }
    });
  }
  const addSkillForm = (group: Item) => <form onSubmit={(event) => void addSkill(group, event)} className="flex flex-wrap items-end gap-3">
    <div className="min-w-48 flex-1"><TextField label={`Add a skill to ${group.name}`} value={skillName[group.id] ?? ""} onChange={(e) => setSkillName({ ...skillName, [group.id]: e.target.value })} /></div>
    <BusyButton type="submit" className="ds-button ds-button-secondary" busy={actions.pending === `add-skill-${group.id}`} busyText="Adding…" disabled={!(skillName[group.id] ?? "").trim()}>Add skill</BusyButton>
  </form>;
  const groupNotice = (group: Item) => notice && notice.group === group.id ? <p role="alert" className="studio-dialog-error">{notice.text}</p> : null;

  function startEdit(kind: "group" | "skill", item: Item) {
    setNotice(null); setEditError(""); setEditing({ kind, item, name: item.name, group: item.group ?? 0 });
  }
  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const name = editing.name.trim();
    if (!name) { setEditError("Enter a name."); return; }
    const { kind, item } = editing;
    await actions.run("save-edit", async () => {
      try {
        // The address (slug) stays as it was, so a rename does not change any page address.
        const saved = await studioRequest<Item>(`${route(kind)}/${item.id}`, "PATCH",
          { name, ...(kind === "skill" ? { group: editing.group } : {}), expected_revision: item.revision });
        if (kind === "group") onReplace(allGroups.map((g) => (g.id === saved.id ? saved : g)), allSkills);
        else onReplace(allGroups, allSkills.map((k) => (k.id === saved.id ? saved : k)));
        setEditing(null); toast(kind === "group" ? "Group saved." : "Skill saved."); void refresh();
      } catch (reason) {
        setEditError(reason instanceof StudioError && reason.status === 409
          ? "This changed somewhere else. Close this popup; the list has been reloaded." : failure(reason, "Unable to save."));
        if (reason instanceof StudioError && reason.status === 409) void refresh();
      }
    });
  }
  async function removeItem(kind: "group" | "skill", item: Item) {
    setNotice(null);
    const members = allSkills.filter((skill) => skill.group === item.id).length;
    if (kind === "group" && members > 0) {
      setNotice({ group: item.id, text: `“${item.name}” still has ${members} skill${members === 1 ? "" : "s"}. Move ${members === 1 ? "it" : "them"} to another group (Edit › Group) or delete ${members === 1 ? "it" : "them"} first.` });
      return;
    }
    if (!await confirm({ title: `Delete “${item.name}”?`,
      description: kind === "skill" ? "It is also removed from any job or credential that lists it. This cannot be undone." : "This cannot be undone.",
      confirmLabel: kind === "group" ? "Delete group" : "Delete skill", destructive: true })) return;
    await actions.run(`delete-${kind}-${item.id}`, async () => {
      try {
        await studioRequest(`${route(kind)}/${item.id}`, "DELETE", { expected_revision: item.revision, permanent: true, confirm: true });
        if (kind === "group") onReplace(allGroups.filter((g) => g.id !== item.id), allSkills);
        else onReplace(allGroups, allSkills.filter((k) => k.id !== item.id));
        toast(kind === "group" ? "Group deleted." : "Skill deleted."); void refresh();
      } catch (reason) {
        setNotice({ group: kind === "group" ? item.id : item.group ?? 0, text: failure(reason, "Unable to delete.") });
        void refresh();
      }
    });
  }

  const sectionNotice = notice?.group === 0 ? notice.text : "";
  return <section className="ds-card grid gap-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-xl font-semibold">Skill groups</h2>
        <p className="ds-muted mt-1 text-sm">{view === "board"
          ? "Drag a skill to another group to move it, or use its ⋯ menu. The star features a skill."
          : "Groups hold skills without proficiency claims. To move a skill to another group, choose Edit."}</p>
      </div>
      <div role="group" aria-label="Skills view" className="flex gap-1">
        <button type="button" className="editor-tool" aria-pressed={view === "board"} onClick={() => setView("board")}><Columns3 size={16} aria-hidden="true" />Board</button>
        <button type="button" className="editor-tool" aria-pressed={view === "list"} onClick={() => setView("list")}><List size={16} aria-hidden="true" />List</button>
      </div>
    </div>
    {sectionNotice && <p role="alert" className="studio-dialog-error">{sectionNotice}</p>}
    <form onSubmit={addGroup} className="flex flex-wrap items-end gap-3">
      <div className="min-w-60 flex-1"><TextField label="New group name" value={groupName} onChange={(e) => setGroupName(e.target.value)} /></div>
      <BusyButton type="submit" className="ds-button ds-button-primary" busy={actions.pending === "add-group"} busyText="Adding…" disabled={!groupName.trim()}>Add group</BusyButton>
    </form>
    {allGroups.length === 0 && <p className="ds-muted">No groups yet. Add one above, then add skills to it.</p>}
    {view === "board" && <SkillsBoard groups={allGroups} skills={allSkills} usage={usage} busy={actions.busy}
      onMove={(skill, group) => void moveSkill(skill as Item, group as Item)} onFeature={(skill) => void toggleFeatured(skill as Item)}
      onEdit={(kind, item) => startEdit(kind, item as Item)} onDelete={(kind, item) => void removeItem(kind, item as Item)}
      renderAdd={(group) => addSkillForm(group as Item)} renderNotice={(group) => groupNotice(group as Item)} />}
    {view === "list" && byName(allGroups).map((group) => {
      const members = byName(allSkills.filter((skill) => skill.group === group.id));
      return <div key={group.id} className="grid gap-3 rounded-lg border border-[color:var(--border)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">{group.name} <span className="ds-muted text-sm font-normal">· {members.length} skill{members.length === 1 ? "" : "s"}</span></h3>
          <span className="flex gap-2">
            <button type="button" className="ds-button ds-button-secondary studio-small-button" disabled={actions.busy} onClick={() => startEdit("group", group)}>Edit<span className="sr-only"> group {group.name}</span></button>
            <BusyButton className="ds-button ds-button-secondary studio-small-button text-danger" busy={actions.pending === `delete-group-${group.id}`} busyText="Deleting…" disabled={actions.busy}
              onClick={() => void removeItem("group", group)}>Delete<span className="sr-only"> group {group.name}</span></BusyButton>
          </span>
        </div>
        {groupNotice(group)}
        {members.length === 0 ? <p className="ds-muted text-sm">No skills in this group yet.</p> :
          <div className="grid gap-3">{byLetter(members).map((section) => <section key={section.letter} aria-label={`${group.name}: skills starting with ${section.letter}`} className="studio-letter-row">
          <h4 className="studio-letter">{section.letter}</h4>
          <ul className="grid divide-y divide-[color:var(--border)] rounded-md border border-[color:var(--border)]">{section.items.map((skill) =>
            <li key={skill.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span>{skill.name}</span>
              <span className="flex gap-2">
                <button type="button" className="ds-button ds-button-secondary studio-small-button" disabled={actions.busy} onClick={() => startEdit("skill", skill)}>Edit<span className="sr-only"> skill {skill.name}</span></button>
                <BusyButton className="ds-button ds-button-secondary studio-small-button text-danger" busy={actions.pending === `delete-skill-${skill.id}`} busyText="Deleting…" disabled={actions.busy}
                  onClick={() => void removeItem("skill", skill)}>Delete<span className="sr-only"> skill {skill.name}</span></BusyButton>
              </span>
            </li>)}</ul>
          </section>)}</div>}
        {addSkillForm(group)}
      </div>;
    })}
    <FormDialog open={editing !== null} title={editing?.kind === "group" ? "Edit group" : "Edit skill"} error={editError} onRequestClose={() => setEditing(null)}>
      {editing && <form onSubmit={(event) => void saveEdit(event)} className="flex flex-col gap-4" aria-label={editing.kind === "group" ? "Edit group" : "Edit skill"}>
        <TextField label="Name" required maxLength={160} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
        {editing.kind === "skill" && <Select label="Group" hint="Choose another group to move this skill." value={String(editing.group)} onChange={(e) => setEditing({ ...editing, group: Number(e.target.value) })}>
          {byName(allGroups).map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</Select>}
        <div className="studio-dialog-actions">
          <button type="button" className="ds-button ds-button-secondary" onClick={() => setEditing(null)} disabled={actions.busy}>Cancel</button>
          <BusyButton type="submit" className="ds-button ds-button-primary" busy={actions.pending === "save-edit"} busyText="Saving…">Save</BusyButton>
        </div>
      </form>}
    </FormDialog>
  </section>;
}

function CredentialImport({ profile, onDone, onError, onMessage }: { profile: number; onDone: () => Promise<void>; onError: (message: string) => void; onMessage: (message: string) => void }) {
  const confirm = useConfirm();
  const [json, setJson] = useState("");
  const actions = useBusyAction();
  async function run(dryRun: boolean) {
    let credentials: unknown;
    try { credentials = JSON.parse(json); } catch { onError("The import box must contain valid JSON."); return; }
    if (!dryRun && !await confirm({ title: "Import these credentials as private drafts? Nothing will be published automatically.", confirmLabel: "Import", destructive: true })) return;
    await actions.run(dryRun ? "validate" : "import", async () => {
      try {
        const result = await studioRequest<{ created: number; skipped: number; dry_run: boolean }>("/api/studio/career/import", "POST", { profile, credentials, dry_run: dryRun });
        onError("");
        if (!dryRun) await onDone();
        onMessage(`${result.dry_run ? "Validated" : "Imported"} ${result.created} credentials; skipped ${result.skipped} duplicates. Imported credentials remain private drafts.`);
      } catch (reason) { onError(reason instanceof Error ? reason.message : "Unable to import credentials."); }
    });
  }
  return <MoreOptions label="More: import credentials">
    <label className="ds-label" htmlFor="credential-import">Credential JSON</label>
    <textarea id="credential-import" className="ds-input min-h-32 font-mono text-xs" value={json} onChange={(event) => setJson(event.target.value)} />
    <div className="flex flex-wrap gap-3">
      <BusyButton className="ds-button ds-button-secondary" disabled={!json.trim() || actions.busy} busy={actions.pending === "validate"} busyText="Validating…" onClick={() => void run(true)}>Validate without creating</BusyButton>
      <BusyButton className="ds-button ds-button-primary" disabled={!json.trim() || actions.busy} busy={actions.pending === "import"} busyText="Importing…" onClick={() => void run(false)}>Import private drafts</BusyButton>
    </div>
  </MoreOptions>;
}
