"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useConfirm } from "@/components/admin/ui/confirm";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { Breadcrumbs } from "@/components/design-system/primitives";
import { useUnsavedChanges } from "@/components/admin/crud";
import { PermanentDeleteButton } from "@/components/admin/permanent-delete";
import { StatusChip } from "@/components/admin/status-chip";
import { useStudioToast } from "@/components/admin/studio-shell";
import { MediaLibrary, type MediaAsset } from "@/components/admin/media-library";
import { studioRequest, StudioError } from "@/lib/studio-client";
import { nowLocalDateTime, toLocalDateTime, toUtcDateTime } from "@/lib/dates";
import type { PublicationStatus } from "@/lib/content";

type Resource = "organizations" | "education" | "experiences" | "skill-groups" | "skills" | "credentials";
type Value = string | number | boolean | null | number[] | string[];
type Form = Record<string, Value>;
type Item = Form & { id: number; revision: number; overlapping_ids?: number[] };
type Choice = { value: string; label: string };
type Field = {
  key: string; label: string;
  kind: "text" | "textarea" | "number" | "checkbox" | "select" | "lines" | "multi";
  options?: Choice[]; hint?: string; width?: "full"; required?: boolean;
};

const resources: { key: Resource; label: string; description: string }[] = [
  { key: "organizations", label: "Organizations", description: "Employers, schools and credential issuers." },
  { key: "education", label: "Education", description: "Qualifications with precision-aware dates." },
  { key: "experiences", label: "Experience", description: "Roles, achievements and confidential redaction." },
  { key: "skill-groups", label: "Skill groups", description: "Grouped competencies without proficiency claims." },
  { key: "skills", label: "Skills", description: "Individual named skills, ordered within their group." },
  { key: "credentials", label: "Certifications", description: "Credentials, verification and certificate images." },
];
const precisions: Choice[] = [
  { value: "", label: "Undated" }, { value: "year", label: "Year only" },
  { value: "month", label: "Year and month" }, { value: "day", label: "Full date" },
];
const statuses: Choice[] = [
  { value: "draft", label: "Draft" }, { value: "published", label: "Published" }, { value: "archived", label: "Archived" },
];
const str = (form: Form, key: string) => {
  const value = form[key];
  return typeof value === "string" ? value : value == null ? "" : String(value);
};
const bool = (form: Form, key: string) => form[key] === true;
const num = (form: Form, key: string) => {
  const value = form[key];
  if (value === null || value === "" || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const array = (form: Form, key: string): number[] =>
  Array.isArray(form[key]) ? (form[key] as number[]).filter((value) => typeof value === "number") : [];
const lines = (form: Form, key: string): string[] =>
  str(form, key).split(/\r?\n/).map((value) => value.trim()).filter(Boolean);

function dateFields(prefix: string): Field[] {
  const label = prefix === "start" ? "Start" : prefix === "end" ? "End" : prefix === "issued" ? "Issued" : "Expires";
  return [
    { key: `${prefix}_precision`, label: `${label} precision`, kind: "select", options: precisions },
    { key: `${prefix}_year`, label: `${label} year`, kind: "number" },
    { key: `${prefix}_month`, label: `${label} month`, kind: "number" },
    { key: `${prefix}_day`, label: `${label} day`, kind: "number" },
  ];
}
function fields(resource: Resource, organizations: Choice[], skillGroups: Choice[], skills: Choice[]): Field[] {
  const org: Field = { key: "organization", label: "Linked organization", kind: "select",
    options: [{ value: "", label: "Use a plain-text name instead" }, ...organizations] };
  const skillList: Field = { key: "skills", label: "Related skills", kind: "multi", options: skills };
  if (resource === "organizations") return [
    { key: "name", label: "Name", kind: "text" }, { key: "slug", label: "Slug", kind: "text" },
    { key: "website", label: "Website", kind: "text" }, { key: "description", label: "Description", kind: "textarea" },
  ];
  if (resource === "education") return [org,
    { key: "organization_name", label: "Plain-text institution name", kind: "text" },
    { key: "slug", label: "Slug", kind: "text" }, { key: "degree", label: "Qualification", kind: "text" },
    { key: "field_of_study", label: "Field of study", kind: "text" }, { key: "location", label: "Location", kind: "text" },
    { key: "summary", label: "Summary", kind: "textarea" },
    { key: "achievements", label: "Achievements (one per line)", kind: "lines" },
    { key: "is_current", label: "Currently studying", kind: "checkbox" },
    { key: "verified_url", label: "Verified URL", kind: "text" }, ...dateFields("start"), ...dateFields("end"),
  ];
  if (resource === "experiences") return [org,
    { key: "organization_name", label: "Plain-text organization name", kind: "text" },
    { key: "slug", label: "Slug", kind: "text" }, { key: "role", label: "Role", kind: "text" },
    { key: "employment_type", label: "Employment type", kind: "text" }, { key: "location", label: "Location", kind: "text" },
    { key: "summary", label: "Summary", kind: "textarea" },
    { key: "achievements", label: "Achievements (one per line)", kind: "lines" },
    { key: "is_current", label: "Current role", kind: "checkbox" },
    { key: "is_confidential", label: "Confidential — redact all identifying details publicly", kind: "checkbox" },
    { key: "confidential_note", label: "Private source note", kind: "textarea", hint: "Never included in public responses." },
    { key: "verified_url", label: "Verified URL", kind: "text" }, skillList, ...dateFields("start"), ...dateFields("end"),
  ];
  if (resource === "skill-groups") return [
    { key: "name", label: "Group name", kind: "text" }, { key: "slug", label: "Slug", kind: "text" },
    { key: "description", label: "Description", kind: "textarea" }, { key: "position", label: "Position", kind: "number" },
  ];
  if (resource === "skills") return [
    { key: "group", label: "Group", kind: "select", required: true, options: [{ value: "", label: "Choose a group" }, ...skillGroups] },
    { key: "name", label: "Skill name", kind: "text" }, { key: "slug", label: "Slug", kind: "text" },
    { key: "description", label: "Description", kind: "textarea" }, { key: "position", label: "Position", kind: "number" },
    { key: "is_featured", label: "Featured", kind: "checkbox" },
  ];
  return [org,
    { key: "issuer_name", label: "Plain-text issuer name", kind: "text" },
    { key: "title", label: "Credential title", kind: "text" }, { key: "slug", label: "Slug", kind: "text" },
    { key: "credential_id", label: "Credential ID", kind: "text" }, { key: "credential_type", label: "Type", kind: "text" },
    { key: "description", label: "Description", kind: "textarea" },
    { key: "achievements", label: "Evidence (one per line)", kind: "lines" },
    { key: "verification_status", label: "Verification", kind: "select",
      options: [{ value: "unverified", label: "Unverified" }, { value: "verified", label: "Verified with URL" }] },
    { key: "verified_url", label: "Verified URL", kind: "text" }, skillList,
    ...dateFields("issued"), ...dateFields("expires"),
  ];
}
function emptyForm(resource: Resource): Form {
  const form: Form = { status: "draft", publish_local: "" };
  for (const field of fields(resource, [], [], [])) {
    form[field.key] = field.kind === "checkbox" ? false : field.kind === "multi" || field.kind === "lines" ? []
      : field.kind === "number" || field.key.endsWith("_id") ? null : "";
  }
  if (resource === "credentials") form.verification_status = "unverified";
  return form;
}
function asForm(item: Item): Form {
  const form: Form = {};
  for (const [key, value] of Object.entries(item)) {
    if (["id", "revision", "profile", "publish_at", "attached_media_id", "overlapping_ids"].includes(key)) continue;
    form[key] = value;
  }
  form.publish_local = toLocalDateTime(typeof item.publish_at === "string" ? item.publish_at : null);
  form.media_asset_id = typeof item.attached_media_id === "number" ? item.attached_media_id : null;
  return form;
}
function payloadFor(resource: Resource, form: Form, selected: Item | null, profile: number): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const field of fields(resource, [], [], [])) {
    if (field.kind === "checkbox") payload[field.key] = bool(form, field.key);
    else if (field.kind === "lines") payload[field.key] = lines(form, field.key);
    else if (field.kind === "multi") payload[field.key] = array(form, field.key);
    else if (field.kind === "number") payload[field.key] = num(form, field.key);
    else payload[field.key] = str(form, field.key);
  }
  if (["education", "experiences", "credentials"].includes(resource)) payload.media_asset_id = num(form, "media_asset_id");
  payload.status = str(form, "status");
  payload.publish_at = toUtcDateTime(str(form, "publish_local"), selected && typeof selected.publish_at === "string" ? selected.publish_at : null);
  if (selected) payload.expected_revision = selected.revision;
  else payload.profile = profile;
  return payload;
}

type CareerTab = Resource | "import";
const CAREER_TABS: CareerTab[] = [...resources.map((item) => item.key), "import"];
function parseCareerTab(value: string | null): CareerTab {
  return CAREER_TABS.includes(value as CareerTab) ? (value as CareerTab) : "organizations";
}

export function CareerEditor() {
  const confirm = useConfirm();
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = parseCareerTab(searchParams.get("tab"));
  const resource: Resource = activeTab === "import" ? "credentials" : activeTab;
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<Item | null>(null);
  const [form, setForm] = useState<Form>(emptyForm(resource));
  const [initial, setInitial] = useState<Form>(emptyForm(resource));
  const [organizations, setOrganizations] = useState<Choice[]>([]);
  const [skillGroups, setSkillGroups] = useState<Choice[]>([]);
  const [skills, setSkills] = useState<Choice[]>([]);
  const [importText, setImportText] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const toast = useStudioToast();
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  useUnsavedChanges(dirty);
  const endpoint = `/api/studio/career-${resource}`;

  async function setTab(next: CareerTab) {
    if (next === activeTab) return;
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    const nextResource: Resource = next === "import" ? "credentials" : next;
    const blank = emptyForm(nextResource);
    setSelected(null); setForm(blank); setInitial(blank); setError(""); setMessage("");
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  const load = useCallback(async () => {
    try {
      const data = await studioRequest<{ results: Item[] }>(`${endpoint}?profile=${id}`);
      setItems(data.results); setError("");
    } catch {
      setError("Unable to load this content. Check your connection and retry.");
    } finally { setLoading(false); }
  }, [endpoint, id]);
  const loadChoices = useCallback(async () => {
    try {
      const [orgs, groups, skillItems] = await Promise.all([
        studioRequest<{ results: Item[] }>(`/api/studio/career-organizations?profile=${id}`),
        studioRequest<{ results: Item[] }>(`/api/studio/career-skill-groups?profile=${id}`),
        studioRequest<{ results: Item[] }>(`/api/studio/career-skills?profile=${id}`),
      ]);
      setOrganizations(orgs.results.map((item) => ({ value: String(item.id), label: str(item, "name") })));
      setSkillGroups(groups.results.map((item) => ({ value: String(item.id), label: str(item, "name") })));
      setSkills(skillItems.results.map((item) => ({ value: String(item.id), label: str(item, "name") })));
    } catch { setError("Unable to load related content."); }
  }, [id]);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await studioRequest<{ results: Item[] }>(`${endpoint}?profile=${id}`);
        if (active) { setItems(data.results); setError(""); }
      } catch { if (active) setError("Unable to load this content. Check your connection and retry."); }
      finally { if (active) setLoading(false); }
    })();
    void (async () => {
      try {
        const [orgs, groups, skillItems] = await Promise.all([
          studioRequest<{ results: Item[] }>(`/api/studio/career-organizations?profile=${id}`),
          studioRequest<{ results: Item[] }>(`/api/studio/career-skill-groups?profile=${id}`),
          studioRequest<{ results: Item[] }>(`/api/studio/career-skills?profile=${id}`),
        ]);
        if (!active) return;
        setOrganizations(orgs.results.map((item) => ({ value: String(item.id), label: str(item, "name") })));
        setSkillGroups(groups.results.map((item) => ({ value: String(item.id), label: str(item, "name") })));
        setSkills(skillItems.results.map((item) => ({ value: String(item.id), label: str(item, "name") })));
      } catch { if (active) setError("Unable to load related content."); }
    })();
    return () => { active = false; };
  }, [endpoint, id]);

  async function select(item: Item | null) {
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    const next = item ? asForm(item) : emptyForm(resource);
    setSelected(item); setForm(next); setInitial(next); setError(""); setMessage("");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setMessage("");
    try {
      const payload = payloadFor(resource, form, selected, Number(id));
      const result = selected
        ? await studioRequest<Item>(`${endpoint}/${selected.id}`, "PATCH", payload)
        : await studioRequest<Item>(endpoint, "POST", payload);
      setSelected(result); setForm(asForm(result)); setInitial(asForm(result));
      setMessage("Saved. Public visibility requires a published, due profile.");
      toast("Career content saved.");
      await Promise.all([load(), loadChoices()]);
    } catch (reason) {
      setError(reason instanceof StudioError && reason.status === 409
        ? "This item changed elsewhere or the slug is unavailable. Reload before retrying."
        : reason instanceof Error ? reason.message : "Unable to save this content.");
    } finally { setSaving(false); }
  }
  async function archive(item: Item) {
    if (!await confirm({ title: "Archive this item? It will no longer appear publicly. You can still delete it permanently later.", confirmLabel: "Archive", destructive: true })) return;
    try {
      await studioRequest(`${endpoint}/${item.id}`, "DELETE", { expected_revision: item.revision });
      if (selected?.id === item.id) { const blank = emptyForm(resource); setSelected(null); setForm(blank); setInitial(blank); }
      toast("Item archived."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to archive this item."); }
  }
  async function removePermanently(item: Item) {
    try {
      await studioRequest(`${endpoint}/${item.id}`, "DELETE", {
        expected_revision: item.revision, permanent: true, confirm: true,
      });
      if (selected?.id === item.id) { const blank = emptyForm(resource); setSelected(null); setForm(blank); setInitial(blank); }
      toast("Item permanently deleted."); await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete this item permanently.");
      throw reason;
    }
  }
  async function runImport(dryRun: boolean) {
    setError(""); setMessage("");
    let credentials: unknown;
    try { credentials = JSON.parse(importText); }
    catch { setError("The import box must contain valid JSON."); return; }
    if (!await confirm({ title: dryRun ? "Validate these credentials without creating records?" :
      "Import these credentials as private drafts? Nothing will be published automatically.", confirmLabel: "Publish", destructive: true })) return;
    try {
      const result = await studioRequest<{ created: number; skipped: number; dry_run: boolean }>(
        "/api/studio/career/import", "POST", { profile: Number(id), credentials, dry_run: dryRun });
      setMessage(`${result.dry_run ? "Validated" : "Imported"} ${result.created} credentials; skipped ${result.skipped} duplicates. Imported credentials remain private drafts.`);
      if (!dryRun) { await load(); }
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to import credentials."); }
  }

  const activeFields = fields(resource, organizations, skillGroups, skills);
  const hasMedia = ["education", "experiences", "credentials"].includes(resource);
  return <div className="space-y-7">
    <Breadcrumbs items={[{ label: "Studio", href: "/admin/dashboard" }, { label: "Profile", href: "/admin/profile" },
      { label: "Profile", href: "/admin/profile" }, { label: "Career" }]} />
    <header><h1 className="text-3xl font-semibold">Career, education and skills</h1>
      <p className="ds-muted mt-2">Content is private by default. Public visibility requires explicit approval, publication and a due time.</p></header>
    <div className="ds-tabs" role="tablist" aria-label="Career content types">
      {[...resources.map((item) => ({ key: item.key as string, label: item.label })), { key: "import", label: "Import" }].map((item) => (
        <button key={item.key} type="button" role="tab" aria-selected={activeTab === item.key}
          className="ds-tab" data-studio-navigation onClick={() => setTab(item.key as CareerTab)}>{item.label}</button>
      ))}
    </div>
    {error && <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void load()}>Retry</button></div>}
    {message && <p role="status" className="ds-card text-sm">{message}</p>}
    {activeTab === "import" && <section className="ds-card space-y-3">
      <h2 className="text-xl font-semibold">Credential import</h2>
      <p className="ds-muted text-sm">Paste an explicit JSON list. Validation and import create private drafts only; duplicates are skipped by slug.</p>
      <label className="ds-label" htmlFor="credential-import">Credential JSON</label>
      <textarea id="credential-import" className="ds-input min-h-32 font-mono text-xs" value={importText}
        onChange={(event) => setImportText(event.target.value)} placeholder='[{"title":"Example","slug":"example","issuer_name":"Issuer","issued":{"precision":"year","year":2024}}]' />
      <div className="flex flex-wrap gap-3"><button type="button" className="ds-button ds-button-secondary" disabled={!importText.trim()} onClick={() => void runImport(true)}>Validate without creating</button>
        <button type="button" className="ds-button ds-button-primary" disabled={!importText.trim()} onClick={() => void runImport(false)}>Import private drafts</button></div>
    </section>}
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="ds-card">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold">{resources.find((item) => item.key === resource)?.label}</h2>
          <p className="ds-muted mt-1 text-sm">{resources.find((item) => item.key === resource)?.description}</p></div>
          <button type="button" className="ds-button ds-button-secondary" onClick={() => select(null)}>New entry</button></div>
        {loading ? <p role="status" className="mt-4">Loading…</p> : !items.length ? <p className="ds-muted mt-4">No entries yet.</p> :
          <ul className="mt-4 space-y-3">{items.map((item) => <li key={item.id} className="rounded border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" className="ds-link text-left" onClick={() => select(item)}>{str(item, "role") || str(item, "degree") || str(item, "title") || str(item, "name") || `Entry ${item.id}`}</button>
              <StatusChip status={(str(item, "status") || "draft") as PublicationStatus} publishAt={str(item, "publish_at") || null} />
            </div>
            <p className="ds-muted mt-2 text-xs">Revision {item.revision}{item.is_confidential === true ? " · confidential" : ""}
              {Array.isArray(item.overlapping_ids) && item.overlapping_ids.length > 0 ? ` · overlaps ${item.overlapping_ids.join(", ")}` : ""}</p>
            <button type="button" className="ds-link mt-2 text-sm" aria-label={`Archive entry ${item.id}`} onClick={() => void archive(item)}>Archive</button>
            <PermanentDeleteButton itemName={str(item, "role") || str(item, "degree") || str(item, "title") || str(item, "name") || `Entry ${item.id}`}
              onDelete={() => removePermanently(item)} />
          </li>)}</ul>}
      </section>
      <section className="ds-card">
        <h2 className="text-xl font-semibold">{selected ? "Edit entry" : "New private entry"}</h2>
        <form onSubmit={save} className="mt-4 grid gap-4 md:grid-cols-2">
          {activeFields.map((field) => {
            const current = form[field.key];
            const disabled = (field.key.startsWith("end_") && bool(form, "is_current")) ||
              (["month", "day"].includes(field.key.split("_").pop() ?? "") && !str(form, field.key.replace(/_(month|day)$/, "_precision")));
            const common = { id: `career-${field.key}`, className: "ds-input" };
            if (field.kind === "checkbox") return <label key={field.key} className="flex items-center gap-2 md:col-span-2">
              <input type="checkbox" checked={bool(form, field.key)} disabled={disabled} onChange={(event) => setForm({ ...form, [field.key]: event.target.checked })} />{field.label}
              {field.hint && <span className="ds-muted text-xs">{field.hint}</span>}</label>;
            if (field.kind === "textarea" || field.kind === "lines") return <label key={field.key} className="ds-label md:col-span-2" htmlFor={common.id}>
              {field.label}<textarea {...common} className="ds-input min-h-24" disabled={disabled}
                value={field.kind === "lines" ? lines(form, field.key).join("\n") : str(form, field.key)}
                onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} />
              {field.hint && <span className="ds-muted text-sm">{field.hint}</span>}</label>;
            if (field.kind === "select") return <label key={field.key} className="ds-label" htmlFor={common.id}>{field.label}{field.required ? " *" : ""}
              <select {...common} value={str(form, field.key)} disabled={disabled} required={field.required} onChange={(event) => setForm({ ...form, [field.key]: event.target.value,
                ...(field.key.endsWith("_precision") ? { [field.key.replace("_precision", "") + "_year"]: null,
                  [field.key.replace("_precision", "") + "_month"]: null, [field.key.replace("_precision", "") + "_day"]: null } : {}) })}>
                {(field.options ?? []).map((option) => <option key={option.value} value={option.value} disabled={field.required && option.value === ""}>{option.label}</option>)}
              </select></label>;
            if (field.kind === "multi") return <label key={field.key} className="ds-label md:col-span-2" htmlFor={common.id}>{field.label}
              <select {...common} multiple size={5} value={array(form, field.key).map(String)}
                onChange={(event) => setForm({ ...form, [field.key]: Array.from(event.target.selectedOptions).map((option) => Number(option.value)) })}>
                {(field.options ?? []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select></label>;
            return <label key={field.key} className="ds-label" htmlFor={common.id}>{field.label}
              <input {...common} type={field.kind === "number" ? "number" : "text"} value={field.kind === "number" ? (current == null ? "" : String(current)) : str(form, field.key)}
                disabled={disabled} onChange={(event) => setForm({ ...form, [field.key]: event.target.value })} /></label>;
          })}
          {hasMedia && <div className="ds-card md:col-span-2"><p className="font-semibold">Attached media</p>
            <p className="ds-muted mt-1 text-sm">Asset #{typeof form.media_asset_id === "number" ? form.media_asset_id : "none"}. Public content requires a ready public image.</p>
            <div className="mt-3 flex flex-wrap gap-3"><MediaLibrary onSelect={(asset: MediaAsset) => setForm({ ...form, media_asset_id: asset.id })} />
              <button type="button" className="ds-button ds-button-secondary" onClick={() => setForm({ ...form, media_asset_id: null })}>Remove image</button></div></div>}
          <label className="ds-label" htmlFor="career-status">Status<select id="career-status" className="ds-input" value={str(form, "status")}
            onChange={(event) => setForm({ ...form, status: event.target.value })}>{statuses.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <label className="ds-label md:col-span-2" htmlFor="career-publish">Schedule for later (optional)
            <input id="career-publish" className="ds-input" type="datetime-local" value={str(form, "publish_local")}
              onChange={(event) => setForm({ ...form, publish_local: event.target.value })} /></label>
          <div className="md:col-span-2"><button type="button" className="ds-link" onClick={() => setForm({ ...form, publish_local: nowLocalDateTime() })}>Set publish time to now</button><span className="ds-muted text-sm"> — fills the publish time with the current local time. You still need to save the entry.</span></div>
          <div className="flex flex-wrap items-center gap-3 md:col-span-2"><button type="submit" disabled={saving || !dirty} className="ds-button ds-button-primary">{saving ? "Saving…" : "Save entry"}</button>
            {dirty && <span className="ds-muted text-sm">Unsaved changes</span>}</div>
        </form>
      </section>
    </div>
  </div>;
}
