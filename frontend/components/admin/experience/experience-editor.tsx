"use client";

import { useEffect, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { DateWithPrecision, TextArea, TextField, Select, Toggle, type DateValue } from "@/components/admin/ui/fields";
import { ImageField } from "@/components/admin/ui/image-field";
import { MoreOptions } from "@/components/admin/ui/more-options";
import { EditorShell } from "@/components/admin/ui/editor-shell";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import type { MediaAsset } from "@/components/admin/media-library";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError } from "@/lib/studio-client";
import { slugify } from "@/lib/slug";
import { toLocalDateTime, toUtcDateTime } from "@/lib/dates";

/** Experience: four tabs. Organisations are created inline from the combobox; there is no separate tab. */
export type Tab = "jobs" | "education" | "skills" | "credentials";
const TABS: { key: Tab; label: string }[] = [
  { key: "jobs", label: "Jobs" }, { key: "education", label: "Education" },
  { key: "skills", label: "Skills" }, { key: "credentials", label: "Credentials" },
];
const RESOURCE: Record<Exclude<Tab, "skills">, string> = { jobs: "experiences", education: "education", credentials: "credentials" };
const EMPLOYMENT = ["Full-time", "Part-time", "Contract", "Freelance", "Internship", "Volunteer"];

export type Row = { id: number; revision: number; [key: string]: unknown };
type Org = { id: number; name: string };
type Choice = { id: number; name: string };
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

async function resolveOrganisation(profile: number, name: string, orgs: Org[]): Promise<number | null> {
  const clean = name.trim();
  if (!clean) return null;
  const found = orgs.find((org) => org.name.toLowerCase() === clean.toLowerCase());
  if (found) return found.id;
  const created = await studioRequest<Org>("/api/studio/career-organizations", "POST", {
    profile, name: clean, slug: slugify(clean).slice(0, 110) || "organisation", status: "published",
  });
  return created.id;
}

function endpointFor(tab: Tab): string {
  return tab === "skills" ? "" : `/api/studio/career-${RESOURCE[tab]}`;
}

type Loaded = { orgs: Org[]; groups: Choice[]; skills: Choice[]; media: Map<number, MediaAsset>; rows: Row[] };
async function fetchAll(profile: number, tab: Tab): Promise<Loaded> {
  const [orgData, groupData, skillData, media] = await Promise.all([
    studioRequest<{ results: Org[] }>(`/api/studio/career-organizations?profile=${profile}`),
    studioRequest<{ results: Choice[] }>(`/api/studio/career-skill-groups?profile=${profile}`),
    studioRequest<{ results: Choice[] }>(`/api/studio/career-skills?profile=${profile}`),
    loadMediaIndex().catch(() => new Map<number, MediaAsset>()),
  ]);
  const rows = tab === "skills" ? [] : (await studioRequest<{ results: Row[] }>(`${endpointFor(tab)}?profile=${profile}`)).results;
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
    setSelected(null); setForm(emptyForm(next)); setInitial(emptyForm(next)); setOrgName(""); setError(""); setMessage("");
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }
  async function pick(row: Row | null) {
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    const next = row ? asForm(row) : emptyForm(tab);
    setSelected(row); setForm(next); setInitial(next); setOrgName(text(next.organization_name)); setError(""); setMessage("");
  }

  /** mode: "draft" keeps the entry unpublished, "publish" makes it live, "unpublish" takes it down, "keep" leaves status as it is. */
  async function save(mode: "draft" | "publish" | "unpublish" | "keep", event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const publish = mode === "publish";
    setSaving(true); setError(""); setMessage(""); setErrors({});
    try {
      const organization = tab === "skills" ? null : await resolveOrganisation(profile, orgName, orgs);
      const payload: Form = {
        ...form,
        ...(tab === "jobs" ? { organization, organization_name: "" } : {}),
        ...(tab === "education" ? { organization, organization_name: "" } : {}),
        ...(tab === "credentials" ? { organization, issuer_name: "" } : {}),
        slug: text(form.slug) || slugify(text(form.role) || text(form.degree) || text(form.title)),
        status: mode === "publish" ? "published" : mode === "unpublish" || (mode === "draft" && !selected) ? "draft" : text(form.status) || "draft",
        publish_at: toUtcDateTime(text(form.publish_local), selected && typeof selected.publish_at === "string" ? selected.publish_at : null),
      };
      delete payload.publish_local;
      if (tab === "credentials") payload.verification_status = text(form.verification_status) || "unverified";
      if (selected) payload.expected_revision = selected.revision; else payload.profile = profile;
      const result = selected
        ? await studioRequest<Row>(`${endpoint}/${selected.id}`, "PATCH", payload)
        : await studioRequest<Row>(endpoint, "POST", payload);
      setSelected(result); setForm(asForm(result)); setInitial(asForm(result)); setOrgName(text(result.organization_name));
      setMessage(publish ? "Published. It shows on the public site when the profile is published and due." : mode === "unpublish" ? "Unpublished." : "Saved.");
      toast("Experience saved.");
      await loadAll();
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setConflict(true);
      else if (reason instanceof StudioError && reason.fields && Object.keys(reason.fields).length) { setErrors(reason.fields); setError("Check the highlighted fields."); }
      else setError(reason instanceof Error ? reason.message : "Unable to save this entry.");
    } finally { setSaving(false); }
  }
  async function archive(row: Row) {
    if (!await confirm({ title: "Archive this entry? It will no longer appear publicly.", confirmLabel: "Archive", destructive: true })) return;
    try {
      await studioRequest(`${endpoint}/${row.id}`, "DELETE", { expected_revision: row.revision });
      if (selected?.id === row.id) await pick(null);
      toast("Entry archived."); await loadAll();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to archive this entry."); }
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
    {error && <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void loadAll()}>Retry</button></div>}
    {message && <p role="status" className="ds-card text-sm">{message}</p>}
    <div id="exp-panel" role="tabpanel" aria-labelledby={`exp-tab-${tab}`} className="grid gap-6 lg:grid-cols-2">
      {tab === "skills"
        ? <SkillsTab profile={profile} groups={groups} skills={skills} onChanged={loadAll} onError={setError} />
        : <>
          <section className="ds-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold">{TABS.find((item) => item.key === tab)?.label} entries</h2>
              <button type="button" className="ds-button ds-button-secondary" onClick={() => void pick(null)}>New entry</button>
            </div>
            {loading ? <p role="status" className="mt-4">Loading…</p> : !rows.length ? <p className="ds-muted mt-4">No entries yet.</p> :
              <ul className="mt-4 space-y-3">{rows.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[color:var(--border)] pb-3">
                <button type="button" className="ds-link text-left" onClick={() => void pick(row)}>{label(row)}</button>
                <span className="ds-muted text-xs">{text(row.status) || "draft"}</span>
                <button type="button" className="ds-link text-sm" aria-label={`Archive entry ${row.id}`} onClick={() => void archive(row)}>Archive</button>
              </li>)}</ul>}
          </section>
          <section className="ds-card">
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
                <SkillChips skills={skills} value={Array.isArray(form.skills) ? form.skills as number[] : []} onChange={(ids) => set("skills", ids)} />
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
                  onChange={(asset) => set("media_asset_id", asset?.id ?? null)} hint="Public credentials need a ready public image." />
                <TextField label="Verification URL" value={text(form.verified_url)} error={errors.verified_url?.[0]} onChange={(e) => set("verified_url", e.target.value)} />
                <Toggle id="exp-verified" label="Verified" checked={verified} hint="Unverified links are hidden from the public site."
                  onChange={(value) => set("verification_status", value ? "verified" : "unverified")} />
                <SkillChips skills={skills} value={Array.isArray(form.skills) ? form.skills as number[] : []} onChange={(ids) => set("skills", ids)} />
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
          </section>
        </>}
    </div>
    {tab === "credentials" && <CredentialImport profile={profile} onDone={loadAll} onError={setError} onMessage={setMessage} />}
    <ConflictDialog open={conflict} unsaved={form} onReload={() => { setConflict(false); void loadAll(); }} onClose={() => setConflict(false)} />
  </div>;
}

/** Chips for related skills: click to add or remove. */
export function SkillChips({ skills, value, onChange }: { skills: Choice[]; value: number[]; onChange: (ids: number[]) => void }) {
  return <fieldset className="grid gap-2"><legend className="ds-label">Related skills</legend>
    {skills.length === 0 ? <p className="ds-muted text-sm">No skills yet. Add them on the Skills tab.</p> :
      <div className="flex flex-wrap gap-2">{skills.map((skill) => <label key={skill.id} className="career-badge">
        <input type="checkbox" className="mr-1" checked={value.includes(skill.id)} onChange={(event) => onChange(event.target.checked ? [...value, skill.id] : value.filter((item) => item !== skill.id))} />{skill.name}
      </label>)}</div>}
  </fieldset>;
}

function SkillsTab({ profile, groups, skills, onChanged, onError }: {
  profile: number; groups: Choice[]; skills: Choice[]; onChanged: () => Promise<void>; onError: (message: string) => void;
}) {
  const [groupName, setGroupName] = useState("");
  const [skillName, setSkillName] = useState<Record<number, string>>({});
  async function addGroup(event: FormEvent) {
    event.preventDefault();
    if (!groupName.trim()) return;
    try { await studioRequest("/api/studio/career-skill-groups", "POST", { profile, name: groupName.trim(), slug: slugify(groupName).slice(0, 110) || "group", position: groups.length }); setGroupName(""); await onChanged(); }
    catch (reason) { onError(reason instanceof Error ? reason.message : "Unable to add the group."); }
  }
  async function addSkill(group: Choice, event: FormEvent) {
    event.preventDefault();
    const name = (skillName[group.id] ?? "").trim();
    if (!name) return;
    try { await studioRequest("/api/studio/career-skills", "POST", { profile, group: group.id, name, slug: slugify(name).slice(0, 110) || "skill", position: skills.length }); setSkillName({ ...skillName, [group.id]: "" }); await onChanged(); }
    catch (reason) { onError(reason instanceof Error ? reason.message : "Unable to add the skill."); }
  }
  async function move(skill: Choice & { group?: number; revision?: number }, group: number) {
    try { await studioRequest(`/api/studio/career-skills/${skill.id}`, "PATCH", { group, expected_revision: skill.revision }); await onChanged(); }
    catch (reason) { onError(reason instanceof Error ? reason.message : "Unable to move the skill."); }
  }
  return <section className="ds-card grid gap-5">
    <h2 className="text-xl font-semibold">Skill groups</h2>
    <p className="ds-muted text-sm">Groups hold skills without proficiency claims. Use a Move to button under a skill to put it in another group.</p>
    <form onSubmit={addGroup} className="flex flex-wrap items-end gap-3">
      <TextField label="New group name" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
      <button type="submit" className="ds-button ds-button-secondary">Add group</button>
    </form>
    {groups.map((group) => {
      const members = skills.filter((skill) => (skill as Choice & { group?: number }).group === group.id);
      return <div key={group.id} className="grid gap-3 border-t border-[color:var(--border)] pt-4">
        <h3 className="font-semibold">{group.name}</h3>
        <ul className="grid gap-2">{members.map((skill) => <li key={skill.id} className="flex flex-wrap items-center gap-2">
          <span className="mr-2">{skill.name}</span>
          <span className="ds-muted text-sm">Move to:</span>
          {groups.filter((option) => option.id !== group.id).map((option) => <button key={option.id} type="button" className="ds-button ds-button-secondary"
            aria-label={`Move ${skill.name} to ${option.name}`} onClick={() => void move(skill as Choice & { group?: number; revision?: number }, option.id)}>{option.name}</button>)}
          {groups.length < 2 && <span className="ds-muted text-sm">Add another group to move this skill.</span>}
        </li>)}</ul>
        <form onSubmit={(event) => void addSkill(group, event)} className="flex flex-wrap items-end gap-3">
          <TextField label={`Add a skill to ${group.name}`} value={skillName[group.id] ?? ""} onChange={(e) => setSkillName({ ...skillName, [group.id]: e.target.value })} />
          <button type="submit" className="ds-button ds-button-secondary">Add skill</button>
        </form>
      </div>;
    })}
  </section>;
}

function CredentialImport({ profile, onDone, onError, onMessage }: { profile: number; onDone: () => Promise<void>; onError: (message: string) => void; onMessage: (message: string) => void }) {
  const confirm = useConfirm();
  const [json, setJson] = useState("");
  async function run(dryRun: boolean) {
    let credentials: unknown;
    try { credentials = JSON.parse(json); } catch { onError("The import box must contain valid JSON."); return; }
    if (!dryRun && !await confirm({ title: "Import these credentials as private drafts? Nothing will be published automatically.", confirmLabel: "Import", destructive: true })) return;
    try {
      const result = await studioRequest<{ created: number; skipped: number; dry_run: boolean }>("/api/studio/career/import", "POST", { profile, credentials, dry_run: dryRun });
      onError("");
      if (!dryRun) await onDone();
      onMessage(`${result.dry_run ? "Validated" : "Imported"} ${result.created} credentials; skipped ${result.skipped} duplicates. Imported credentials remain private drafts.`);
    } catch (reason) { onError(reason instanceof Error ? reason.message : "Unable to import credentials."); }
  }
  return <MoreOptions label="More: import credentials">
    <label className="ds-label" htmlFor="credential-import">Credential JSON</label>
    <textarea id="credential-import" className="ds-input min-h-32 font-mono text-xs" value={json} onChange={(event) => setJson(event.target.value)} />
    <div className="flex flex-wrap gap-3">
      <button type="button" className="ds-button ds-button-secondary" disabled={!json.trim()} onClick={() => void run(true)}>Validate without creating</button>
      <button type="button" className="ds-button ds-button-primary" disabled={!json.trim()} onClick={() => void run(false)}>Import private drafts</button>
    </div>
  </MoreOptions>;
}
