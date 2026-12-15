"use client";

import { useEffect, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { EditorShell } from "@/components/admin/ui/editor-shell";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { SkillChips, type SkillItem } from "@/components/admin/ui/skill-chips";
import { Select, TextArea, TextField, Toggle } from "@/components/admin/ui/fields";
import { ListView, type ListItem } from "@/components/admin/ui/list-view";
import { MoreOptions } from "@/components/admin/ui/more-options";
import { SlugField } from "@/components/admin/ui/slug";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError, describeFieldErrors } from "@/lib/studio-client";
import { toLocalDateTime, toUtcDateTime } from "@/lib/dates";

/** Services: a ListView of services and an editor, opened with ?service=<id> or ?service=new. */
export const ENQUIRY_TYPES = [
  { value: "web_project", label: "Web project" }, { value: "mobile_app", label: "Mobile app" }, { value: "other", label: "Other" },
];

type Row = { id: number; revision: number; name: string; slug: string; contribution: string; category: string; public_url: string;
  enquiry_url: string; available: boolean; deliverables: string; skills: number[]; related_projects: number[];
  enquiry_type: string; status: string; publish_at: string | null; updated_at?: string };
type Project = { id: number; title: string };
type Form = Record<string, unknown>;
type Loaded = { profile: number; rows: Row[]; projects: Project[]; skills: SkillItem[]; groups: SkillItem[] };
const text = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));

function emptyForm(): Form {
  return { name: "", slug: "", contribution: "", category: "", public_url: "", enquiry_url: "", available: false,
    deliverables: "", skills: [], related_projects: [], enquiry_type: "other", status: "draft", publish_local: "" };
}
function asForm(row: Row): Form {
  return { ...row, publish_local: toLocalDateTime(typeof row.publish_at === "string" ? row.publish_at : null),
    related_projects: Array.isArray(row.related_projects) ? row.related_projects : [], skills: Array.isArray(row.skills) ? row.skills : [] };
}

async function fetchServices(): Promise<Loaded> {
  const [people, data] = await Promise.all([
    studioRequest<{ results: { id: number }[] }>("/api/studio/profiles"),
    studioRequest<{ results: Row[] }>("/api/studio/editorial-services"),
  ]);
  const profile = people.results[0]?.id ?? 0;
  // Case studies and skills belong to a profile: the backend rejects these lists without one.
  // A service's technologies are skills: the same list as Experience › Skills.
  const [projects, skills, groups] = await Promise.all([
    studioRequest<{ results: Project[] }>(`/api/studio/portfolio-projects?profile=${profile}`),
    studioRequest<{ results: SkillItem[] }>(`/api/studio/career-skills?profile=${profile}`),
    studioRequest<{ results: SkillItem[] }>(`/api/studio/career-skill-groups?profile=${profile}`),
  ]);
  return { profile, rows: data.results, projects: projects.results, skills: skills.results, groups: groups.results };
}

export function ServicesEditor() {
  return <ConfirmProvider><ServicesBody /></ConfirmProvider>;
}

function ServicesBody() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const param = searchParams.get("service");
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    try { setData(await fetchServices()); setError(""); }
    catch { setError("Unable to load services. Check your connection and retry."); }
  }
  useEffect(() => {
    let active = true;
    fetchServices()
      .then((loaded) => { if (active) { setData(loaded); setError(""); } })
      .catch(() => { if (active) setError("Unable to load services. Check your connection and retry."); });
    return () => { active = false; };
  }, []);

  function openEditor(id: number | "new" | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (id === null) params.delete("service"); else params.set("service", String(id));
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }
  async function bulk(ids: number[], change: "publish" | "unpublish" | "delete") {
    const label = change === "publish" ? "Publish" : change === "unpublish" ? "Unpublish" : "Delete";
    if (!await confirm({ title: `${label} ${ids.length} service${ids.length === 1 ? "" : "s"}?`, description: change === "delete" ? "This cannot be undone." : undefined, confirmLabel: label, destructive: change !== "publish" })) return;
    let failure = "";
    try {
      for (const id of ids) {
        const row = data?.rows.find((item) => item.id === id);
        if (!row) continue;
        if (change === "delete") await studioRequest(`/api/studio/editorial-services/${id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
        else await studioRequest(`/api/studio/editorial-services/${id}`, "PATCH", { expected_revision: row.revision, status: change === "publish" ? "published" : "draft" });
      }
      toast(`${label} done.`);
    } catch (reason) { failure = reason instanceof Error ? reason.message : "Some items could not be changed."; }
    await load();
    if (failure) setError(failure);
  }

  if (error && !data) return <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void load()}>Retry</button></div>;
  if (!data) return <p role="status">Loading services…</p>;
  const items: ListItem[] = data.rows.map((row) => ({ id: row.id, title: row.name, status: row.status, publishAt: row.publish_at, updated: row.updated_at ?? "" }));
  const editing = param !== null;
  const selected = param && param !== "new" ? data.rows.find((row) => String(row.id) === param) ?? null : null;
  const missing = editing && param !== "new" && !selected;

  return <div className="grid gap-7">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold">Services</h1>
        <p className="ds-muted mt-2">What you offer. Each service has a summary, deliverables, related case studies and an enquiry type.</p></div>
      <button type="button" className="ds-button ds-button-primary" onClick={() => openEditor("new")}>New service</button>
    </header>
    {error && <div role="alert" className="ds-card">{error}</div>}
    {message && <p role="status" className="ds-card text-sm">{message}</p>}
    <ListView label="Services" items={items} rowHref={(item) => `${pathname}?service=${item.id}`}
      bulkActions={[{ label: "Publish", run: (ids) => bulk(ids, "publish") }, { label: "Unpublish", run: (ids) => bulk(ids, "unpublish") },
        { label: "Delete", destructive: true, run: (ids) => bulk(ids, "delete") }]}
      empty={{ title: "Add your first service", body: "Services tell visitors how to work with you. Publish them to show them on the Services page.", actionLabel: "Add your first service", actionHref: `${pathname}?service=new` }} />
    {missing && <p role="alert" className="ds-card">That service no longer exists. <button type="button" className="ds-link" onClick={() => openEditor(null)}>Back to the list</button></p>}
    {editing && !missing && <ServiceForm key={param} row={selected} data={data} confirm={confirm}
      onSaved={async () => { setMessage("Saved."); toast("Service saved."); await load(); openEditor(null); }}
      onClose={() => openEditor(null)} onMessage={setMessage} onReload={load} />}
  </div>;
}

/** The editor. Keyed by the service id, so each service starts from its own saved values. */
function ServiceForm({ row, data, confirm, onSaved, onClose, onMessage, onReload }: {
  row: Row | null; data: Loaded; confirm: ReturnType<typeof useConfirm>;
  onSaved: (id: number) => Promise<void>; onClose: () => void; onMessage: (message: string) => void; onReload: () => Promise<void>;
}) {
  const [form, setForm] = useState<Form>(() => (row ? asForm(row) : emptyForm()));
  const [initial] = useState<Form>(() => (row ? asForm(row) : emptyForm()));
  const [manualSlug, setManualSlug] = useState(Boolean(row));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [skills, setSkills] = useState<SkillItem[]>(data.skills);
  const [groups, setGroups] = useState<SkillItem[]>(data.groups);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = (key: string, value: unknown) => setForm((current) => ({ ...current, [key]: value }));
  const err = (key: string) => errors[key]?.[0];

  /** mode: "draft" keeps an existing service's status; "publish" and "unpublish" change it. */
  async function save(mode: "draft" | "publish" | "unpublish" | "keep", event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setSaving(true); setError(""); setErrors({});
    const status = mode === "publish" ? "published" : mode === "unpublish" || (mode === "draft" && !row) ? "draft" : text(form.status) || "draft";
    const payload: Record<string, unknown> = {
      profile: data.profile, name: text(form.name), slug: text(form.slug), contribution: text(form.contribution), category: text(form.category),
      public_url: text(form.public_url), enquiry_url: text(form.enquiry_url), available: form.available === true,
      deliverables: text(form.deliverables), skills: Array.isArray(form.skills) ? form.skills : [], enquiry_type: text(form.enquiry_type) || "other",
      related_projects: Array.isArray(form.related_projects) ? form.related_projects : [], status,
      publish_at: toUtcDateTime(text(form.publish_local), row && typeof row.publish_at === "string" ? row.publish_at : null),
    };
    if (row) payload.expected_revision = row.revision;
    try {
      const saved = row
        ? await studioRequest<Row>(`/api/studio/editorial-services/${row.id}`, "PATCH", payload)
        : await studioRequest<Row>("/api/studio/editorial-services", "POST", payload);
      onMessage(mode === "publish" ? "Published." : mode === "unpublish" ? "Unpublished." : "Saved.");
      await onSaved(saved.id);
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setConflict(true);
      else if (reason instanceof StudioError && reason.fields && Object.keys(reason.fields).length) { setErrors(reason.fields); setError(describeFieldErrors(reason.fields)); }
      else setError(reason instanceof Error ? reason.message : "Unable to save this service.");
    } finally { setSaving(false); }
  }
  async function close() {
    if (dirty && !await confirm({ title: "Discard unsaved changes?", confirmLabel: "Discard", destructive: true })) return;
    onClose();
  }

  return <FormDialog wide open error={error} title={row ? row.name : "New service"} onRequestClose={() => void close()}>
  <section aria-label="Service editor">
    <EditorShell title={row ? row.name : "New service"} status={text(form.status) || "draft"} publishAt={row && typeof row.publish_at === "string" ? row.publish_at : null}
      dirty={dirty} busy={saving} actions={{ saveDraft: () => void save("draft"), publish: () => void save("publish"),
        unpublish: () => void save("unpublish"), viewOnSite: "/services" }}>
      <form onSubmit={(event) => void save("keep", event)} className="grid gap-5" noValidate>
        <TextField label="Name" required value={text(form.name)} error={err("name")} onChange={(e) => set("name", e.target.value)} />
        <SlugField title={text(form.name)} value={text(form.slug)} manual={manualSlug} error={err("slug")}
          onChange={(value, manual) => { set("slug", value); setManualSlug(manual); }} />
        <TextArea label="Summary" hint="Shown under the service name." value={text(form.contribution)} error={err("contribution")} onChange={(e) => set("contribution", e.target.value)} />
        <TextArea label="Deliverables (one per line)" value={text(form.deliverables)} error={err("deliverables")} onChange={(e) => set("deliverables", e.target.value)} />
        <SkillChips legend="Technologies" skills={skills} value={Array.isArray(form.skills) ? form.skills as number[] : []} onChange={(ids) => set("skills", ids)}
          profile={data.profile} groups={groups}
          onCreated={(skill, group) => { if (group) setGroups((current) => current.some((item) => item.id === group.id) ? current : [...current, group]);
            setSkills((current) => current.some((item) => item.id === skill.id) ? current : [...current, skill]); }} />
        <fieldset className="grid gap-2"><legend className="ds-label">Related case studies</legend>
          {data.projects.length === 0 ? <p className="ds-muted text-sm">No case studies yet. Add one on the Work page.</p> :
            <select multiple size={Math.min(6, data.projects.length)} className="ds-input" aria-label="Related case studies"
              value={(Array.isArray(form.related_projects) ? form.related_projects as number[] : []).map(String)}
              onChange={(e) => set("related_projects", Array.from(e.target.selectedOptions).map((option) => Number(option.value)))}>
              {data.projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select>}
        </fieldset>
        <Select label="Enquiry type" hint="The Discuss your project button preselects this type on the contact form." value={text(form.enquiry_type) || "other"}
          error={err("enquiry_type")} onChange={(e) => set("enquiry_type", e.target.value)}>
          {ENQUIRY_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select>
        <Toggle id="service-available" label="Available for enquiries" checked={form.available === true} onChange={(v) => set("available", v)} />
        <MoreOptions label="More options">
          <TextField label="Category" value={text(form.category)} onChange={(e) => set("category", e.target.value)} />
          <TextField label="Public URL" value={text(form.public_url)} error={err("public_url")} onChange={(e) => set("public_url", e.target.value)} />
          <TextField label="Enquiry URL" value={text(form.enquiry_url)} error={err("enquiry_url")} onChange={(e) => set("enquiry_url", e.target.value)} />
          <TextField label="Publish at (optional)" type="datetime-local" value={text(form.publish_local)} onChange={(e) => set("publish_local", e.target.value)} />
        </MoreOptions>
      </form>
    </EditorShell>
    <ConflictDialog open={conflict} unsaved={form} onReload={() => { setConflict(false); void onReload(); }} onClose={() => setConflict(false)} />
  </section>
  </FormDialog>;
}
