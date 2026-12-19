"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Plus, Wrench } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { EditorShell } from "@/components/admin/ui/editor-shell";
import { FormDialog } from "@/components/admin/ui/form-dialog";
import { BusyButton } from "@/components/admin/ui/busy-button";
import { SkillChips, type SkillItem } from "@/components/admin/ui/skill-chips";
import { Select, TextArea, TextField, Toggle } from "@/components/admin/ui/fields";
import { ListView, StudioPageHeader, type ListFilter, type ListItem } from "@/components/admin/ui/list-view";
import { publicationDisplay } from "@/lib/publication";
import { MoreOptions } from "@/components/admin/ui/more-options";
import { SlugField } from "@/components/admin/ui/slug";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError, describeFieldErrors } from "@/lib/studio-client";
import { toLocalDateTime, toUtcDateTime } from "@/lib/dates";
import { formatPrice, parsePrice, PRICE_UNITS } from "@/lib/price";
import { useFeature } from "@/components/admin/site/features-page";
import Link from "next/link";

/** Services: a ListView of services and an editor, opened with ?service=<id> or ?service=new. */
type EnquiryType = { value: string; label: string };
/** A to Z by label, with "Other" last (the order the backend sends). */
function orderTypes(types: EnquiryType[]): EnquiryType[] {
  return [...types].sort((a, b) => (a.value === "other" ? 1 : b.value === "other" ? -1 : a.label.localeCompare(b.label, undefined, { sensitivity: "base" })));
}

type Row = { id: number; revision: number; name: string; slug: string; contribution: string; category: string; public_url: string;
  enquiry_url: string; available: boolean; deliverables: string; skills: number[]; related_projects: number[];
  enquiry_type: string; status: string; publish_at: string | null; updated_at?: string;
  /** Phase R10: optional price ("hidden", "from" or "quote"). */
  price_mode?: string; price_ngn?: number | null; price_usd?: number | null; price_unit?: string; price_note?: string };
type Project = { id: number; title: string };
type Form = Record<string, unknown>;
type Loaded = { profile: number; rows: Row[]; projects: Project[]; skills: SkillItem[]; groups: SkillItem[]; enquiryTypes: EnquiryType[] };
const text = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));
/** "500,000" or "500000" → 500000; empty or not a whole number → null (the backend then asks for one). */
const wholeAmount = (value: unknown) => { const digits = text(value).replace(/[\s,]/g, ""); return /^\d{1,13}$/.test(digits) && Number(digits) > 0 ? Number(digits) : null; };

function emptyForm(): Form {
  return { name: "", slug: "", contribution: "", category: "", public_url: "", enquiry_url: "", available: false,
    deliverables: "", skills: [], related_projects: [], enquiry_type: "other", status: "draft", publish_local: "",
    price_mode: "hidden", price_ngn: "", price_usd: "", price_unit: "project", price_note: "" };
}
function asForm(row: Row): Form {
  return { ...row, publish_local: toLocalDateTime(typeof row.publish_at === "string" ? row.publish_at : null),
    price_mode: row.price_mode ?? "hidden", price_ngn: row.price_ngn ? String(row.price_ngn) : "", price_usd: row.price_usd ? String(row.price_usd) : "",
    price_unit: row.price_unit ?? "project", price_note: row.price_note ?? "",
    related_projects: Array.isArray(row.related_projects) ? row.related_projects : [], skills: Array.isArray(row.skills) ? row.skills : [] };
}

async function fetchServices(): Promise<Loaded> {
  const [people, data, types] = await Promise.all([
    studioRequest<{ results: { id: number }[] }>("/api/studio/profiles"),
    studioRequest<{ results: Row[] }>("/api/studio/editorial-services"),
    studioRequest<{ results: EnquiryType[] }>("/api/studio/editorial-enquiry-types"),
  ]);
  const profile = people.results[0]?.id ?? 0;
  // Case studies and skills belong to a profile: the backend rejects these lists without one.
  // A service's technologies are skills: the same list as Experience › Skills.
  const [projects, skills, groups] = await Promise.all([
    studioRequest<{ results: Project[] }>(`/api/studio/portfolio-projects?profile=${profile}`),
    studioRequest<{ results: SkillItem[] }>(`/api/studio/career-skills?profile=${profile}`),
    studioRequest<{ results: SkillItem[] }>(`/api/studio/career-skill-groups?profile=${profile}`),
  ]);
  return { profile, rows: data.results, projects: projects.results, skills: skills.results, groups: groups.results, enquiryTypes: types.results };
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
  const items: ListItem[] = data.rows.map((row) => ({ id: row.id, title: row.name, status: row.status, publishAt: row.publish_at, updated: row.updated_at ?? "",
    meta: [row.category, row.available ? "Taking work" : ""].filter(Boolean).join(" · "),
    viewHref: publicationDisplay({ status: row.status, publish_at: row.publish_at }) === "live" ? `/services#service-${row.slug}` : null }));
  const categories = [...new Set(data.rows.map((row) => row.category).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const categoryFilter: ListFilter<ListItem>[] = categories.length > 1 ? [{ id: "category", label: "Category", options: categories.map((value) => ({ value, label: value })),
    values: (item) => [data.rows.find((row) => row.id === item.id)?.category ?? ""] }] : [];
  const editing = param !== null;
  const selected = param && param !== "new" ? data.rows.find((row) => String(row.id) === param) ?? null : null;
  const missing = editing && param !== "new" && !selected;

  return <div className="grid gap-7">
    <StudioPageHeader title="Services" description="What you offer. Each service has a summary, deliverables, related case studies and an enquiry type."
      actions={<button type="button" className="ds-button ds-button-primary inline-flex items-center gap-2" onClick={() => openEditor("new")}><Plus size={16} aria-hidden="true" />New service</button>} />
    {error && <div role="alert" className="ds-card">{error}</div>}
    {message && <p role="status" className="ds-card text-sm">{message}</p>}
    <ListView label="Services" storageKey="services" items={items} filters={categoryFilter} rowHref={(item) => `${pathname}?service=${item.id}`}
      bulkActions={[{ label: "Publish", run: (ids) => bulk(ids, "publish") }, { label: "Unpublish", run: (ids) => bulk(ids, "unpublish") },
        { label: "Delete", destructive: true, run: (ids) => bulk(ids, "delete") }]}
      empty={{ title: "Add your first service", body: "Services tell visitors how to work with you: what you do, what they get and how to start.",
        where: "Published services appear on the Services page and can be linked from case studies.", icon: <Wrench size={28} />, actionLabel: "Add your first service", actionHref: `${pathname}?service=new` }} />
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
  const [types, setTypes] = useState<EnquiryType[]>(data.enquiryTypes);
  /** The "+ New enquiry type" box: null when closed. */
  const [newType, setNewType] = useState<string | null>(null);
  const [typeBusy, setTypeBusy] = useState(false);
  const [typeProblem, setTypeProblem] = useState("");
  const related = Array.isArray(form.related_projects) ? form.related_projects as number[] : [];
  const projects = [...data.projects].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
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
      price_mode: text(form.price_mode) || "hidden", price_ngn: wholeAmount(form.price_ngn), price_usd: wholeAmount(form.price_usd),
      price_unit: text(form.price_unit) || "project", price_note: text(form.price_note).trim(),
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
  /** Add an enquiry type (an existing name is reused) and choose it for this service. */
  async function addType() {
    const label = (newType ?? "").trim();
    if (!label) { setTypeProblem("Enter a name for the enquiry type."); return; }
    if (typeBusy) return;
    setTypeBusy(true); setTypeProblem("");
    try {
      const created = await studioRequest<EnquiryType>("/api/studio/editorial-enquiry-types", "POST", { label });
      setTypes((current) => orderTypes(current.some((item) => item.value === created.value) ? current : [...current, created]));
      set("enquiry_type", created.value);
      setNewType(null);
    } catch (reason) {
      setTypeProblem(reason instanceof StudioError && reason.fields ? describeFieldErrors(reason.fields) : reason instanceof Error ? reason.message : "Unable to add the enquiry type.");
    } finally { setTypeBusy(false); }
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
        <fieldset className="grid gap-2" aria-describedby="service-related-help"><legend className="ds-label">Related case studies</legend>
          <p id="service-related-help" className="ds-muted text-xs">Tick as many as you like. They show under the service on the Services page.{related.length ? ` ${related.length} selected.` : ""}</p>
          {projects.length === 0 ? <p className="ds-muted text-sm">No case studies yet. Add one on the Work page.</p> :
            <div className="flex flex-wrap gap-2">{projects.map((project) => <label key={project.id} className="career-badge">
              <input type="checkbox" className="mr-1" checked={related.includes(project.id)}
                onChange={(e) => set("related_projects", e.target.checked ? [...related, project.id] : related.filter((id) => id !== project.id))} />{project.title}
            </label>)}</div>}
          {err("related_projects") && <p role="alert" className="text-sm text-danger">{err("related_projects")}</p>}
        </fieldset>
        <div className="grid gap-2">
          <Select label="Enquiry type" hint="The Discuss your project button preselects this type on the contact form." value={text(form.enquiry_type) || "other"}
            error={err("enquiry_type")} onChange={(e) => set("enquiry_type", e.target.value)}>
            {types.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            {/* A saved type that is no longer listed stays selectable. */}
            {text(form.enquiry_type) && !types.some((item) => item.value === text(form.enquiry_type)) && <option value={text(form.enquiry_type)}>{text(form.enquiry_type)}</option>}
          </Select>
          {newType === null ? <div><button type="button" className="ds-link text-sm" onClick={() => { setNewType(""); setTypeProblem(""); }}>+ New enquiry type</button></div>
            : <div className="grid gap-3 rounded-lg border border-[color:var(--border)] p-3" role="group" aria-label="New enquiry type">
              <TextField label="Enquiry type name" hint="Also added to the contact form's list." required maxLength={80} value={newType} autoFocus
                onChange={(e) => setNewType(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void addType(); } }} />
              {typeProblem && <p role="alert" className="text-sm text-danger">{typeProblem}</p>}
              <div className="flex flex-wrap gap-2">
                <BusyButton className="ds-button ds-button-primary studio-small-button" busy={typeBusy} busyText="Adding…" onClick={() => void addType()}>Add enquiry type</BusyButton>
                <button type="button" className="ds-button ds-button-secondary studio-small-button" disabled={typeBusy} onClick={() => { setNewType(null); setTypeProblem(""); }}>Cancel</button>
              </div>
            </div>}
        </div>
        <Toggle id="service-available" label="Available for enquiries" checked={form.available === true} onChange={(v) => set("available", v)} />
        <PriceFields form={form} set={set} err={err} profile={data.profile} />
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

/** Phase R10: the optional price, with a preview of how it reads on the Services page. */
function PriceFields({ form, set, err, profile }: { form: Form; set: (key: string, value: unknown) => void; err: (key: string) => string | undefined; profile: number }) {
  const pricing = useFeature(profile, "service_pricing");
  const mode = text(form.price_mode) || "hidden";
  const preview = parsePrice({ mode, ngn: wholeAmount(form.price_ngn), usd: wholeAmount(form.price_usd), unit: text(form.price_unit), note: text(form.price_note) });
  const shown = preview ? formatPrice(preview) : null;
  return <fieldset className="grid gap-4 rounded-lg border border-[color:var(--border)] p-4">
    <legend className="ds-label px-1">Price (optional)</legend>
    {pricing === false && <p className="ds-muted text-sm">Prices are switched off, so none shows on your site.{" "}
      <Link className="ds-link" href="/admin/features">Switch on Service prices in Features</Link>.</p>}
    <Select label="Show a price" value={mode} error={err("price_mode")} onChange={(e) => set("price_mode", e.target.value)}>
      <option value="hidden">Do not show a price</option>
      <option value="from">From a starting price</option>
      <option value="quote">Contact for a quote</option>
    </Select>
    {mode === "from" && <p className="ds-muted text-sm">Fill in naira, dollars or both. Whole amounts only.</p>}
    {mode === "from" && <div className="grid items-start gap-4 sm:grid-cols-2">
      <TextField label="Starting price in naira (₦)" inputMode="numeric" placeholder="500,000" value={text(form.price_ngn)} error={err("price_ngn")}
        onChange={(e) => set("price_ngn", e.target.value)} />
      <TextField label="Starting price in dollars ($)" inputMode="numeric" placeholder="350" value={text(form.price_usd)} error={err("price_usd")}
        onChange={(e) => set("price_usd", e.target.value)} />
      <Select label="Per" value={text(form.price_unit) || "project"} error={err("price_unit")} onChange={(e) => set("price_unit", e.target.value)}>
        {Object.entries(PRICE_UNITS).map(([value, label]) => <option key={value} value={value}>{label.replace(/^per /, "")}</option>)}
      </Select>
    </div>}
    {mode !== "hidden" && <TextField label="Note (optional)" maxLength={120} placeholder="depends on scope" value={text(form.price_note)} error={err("price_note")}
      onChange={(e) => set("price_note", e.target.value)} />}
    {mode !== "hidden" && <p className="text-sm" aria-live="polite"><span className="ds-muted">Shows as: </span>
      {shown ? <strong>{[shown.amount, shown.unit].filter(Boolean).join(" ")}{preview?.note ? ` (${preview.note})` : ""}</strong>
        : <span className="ds-muted">enter a starting price</span>}</p>}
  </fieldset>;
}
