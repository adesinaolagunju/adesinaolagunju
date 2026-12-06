"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Breadcrumbs } from "@/components/design-system/primitives";
import { useUnsavedChanges } from "@/components/admin/crud";
import { PermanentDeleteButton } from "@/components/admin/permanent-delete";
import { StatusChip } from "@/components/admin/status-chip";
import { useStudioToast } from "@/components/admin/studio-shell";
import { MediaLibrary, type MediaAsset } from "@/components/admin/media-library";
import { studioRequest, StudioError } from "@/lib/studio-client";
import { nowLocalDateTime, toLocalDateTime, toUtcDateTime } from "@/lib/dates";
import type { PublicationStatus } from "@/lib/content";

type SectionForm = { id?: number; kind: string; slug: string; title: string; body: string; position: number;
  status: string; approved: boolean; publish_local: string };
type MetricForm = { id?: number; label: string; value: string; evidence_note: string; claim_approved: boolean; position: number };
type LinkForm = { id?: number; label: string; url: string; kind: string; is_public: boolean; position: number };
type MediaForm = { id?: number; asset: number | null; role: string; caption: string; position: number; is_confidential: boolean };
type ProjectForm = {
  title: string; slug: string; category: string; classification: string; application_category: string; operating_system: string; summary: string; role: string;
  problem: string; solution: string; architecture: string; outcomes: string; lessons: string;
  start_precision: string; start_year: number | null; start_month: number | null; start_day: number | null;
  end_precision: string; end_year: number | null; end_month: number | null; end_day: number | null;
  is_ongoing: boolean; is_confidential: boolean; private_note: string;
  featured: boolean; featured_order: number; technologies: number[];
  status: string; approved: boolean; publish_local: string;
  cover_asset_id: number | null; sections: SectionForm[]; metrics: MetricForm[];
  links: LinkForm[]; project_media: MediaForm[];
};
type ProjectItem = ProjectForm & { id: number; revision: number; publish_at?: string | null;
  attached_cover_asset_id?: number | null; updated_at?: string };
type TechnologyForm = { name: string; slug: string; position: number; status: string; approved: boolean; publish_local: string };
type TechnologyItem = TechnologyForm & { id: number; revision: number; publish_at?: string | null };
type Preview = Record<string, unknown>;

const precisions = ["", "year", "month", "day"];
const statuses = ["draft", "published", "archived"];
const sectionKinds = ["problem", "solution", "architecture", "outcome", "lessons", "custom"];
const linkKinds = ["repository", "demo", "writeup", "other"];
const mediaRoles = ["cover", "gallery", "architecture"];

const str = (form: Record<string, unknown>, key: string) => {
  const value = form[key];
  return typeof value === "string" ? value : value == null ? "" : String(value);
};
const num = (form: Record<string, unknown>, key: string) => {
  const value = form[key];
  if (value === null || value === "" || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const entries = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === "object") : [];

function emptyProject(): ProjectForm {
  return {
    title: "", slug: "", category: "", classification: "creative_work", application_category: "", operating_system: "", summary: "", role: "", problem: "", solution: "", architecture: "",
    outcomes: "", lessons: "", start_precision: "", start_year: null, start_month: null, start_day: null,
    end_precision: "", end_year: null, end_month: null, end_day: null, is_ongoing: false, is_confidential: false,
    private_note: "", featured: false, featured_order: 0, technologies: [], status: "draft", approved: false,
    publish_local: "", cover_asset_id: null, sections: [], metrics: [], links: [], project_media: [],
  };
}

function asProject(item: ProjectItem): ProjectForm {
  const source = { ...item } as Record<string, unknown>;
  const form = emptyProject();
  for (const key of Object.keys(form)) {
    if (["sections", "metrics", "links", "project_media"].includes(key)) continue;
    if (key in source && source[key] !== undefined) (form as unknown as Record<string, unknown>)[key] = source[key];
  }
  form.publish_local = toLocalDateTime(typeof item.publish_at === "string" ? item.publish_at : null);
  form.cover_asset_id = typeof item.attached_cover_asset_id === "number" ? item.attached_cover_asset_id : null;
  form.sections = entries(item.sections).map((section) => ({
    id: typeof section.id === "number" ? section.id : undefined, kind: str(section, "kind"), slug: str(section, "slug"),
    title: str(section, "title"), body: str(section, "body"),
    position: typeof section.position === "number" ? section.position : 0, status: str(section, "status") || "draft",
    approved: section.approved === true,
    publish_local: toLocalDateTime(typeof section.publish_at === "string" ? section.publish_at : null),
  }));
  form.metrics = entries(item.metrics).map((metric) => ({
    id: typeof metric.id === "number" ? metric.id : undefined, label: str(metric, "label"), value: str(metric, "value"),
    evidence_note: str(metric, "evidence_note"), claim_approved: metric.claim_approved === true,
    position: typeof metric.position === "number" ? metric.position : 0,
  }));
  form.links = entries(item.links).map((link) => ({
    id: typeof link.id === "number" ? link.id : undefined, label: str(link, "label"), url: str(link, "url"),
    kind: str(link, "kind") || "other", is_public: link.is_public === true,
    position: typeof link.position === "number" ? link.position : 0,
  }));
  form.project_media = entries(item.project_media).map((media) => ({
    id: typeof media.id === "number" ? media.id : undefined,
    asset: typeof media.asset === "number" ? media.asset : null, role: str(media, "role") || "gallery",
    caption: str(media, "caption"), position: typeof media.position === "number" ? media.position : 0,
    is_confidential: media.is_confidential === true,
  }));
  form.technologies = Array.isArray(item.technologies)
    ? item.technologies.filter((value): value is number => typeof value === "number") : [];
  return form;
}

function payloadFor(form: ProjectForm, selected: ProjectItem | null, profile: number): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  const direct = ["title", "slug", "category", "classification", "application_category", "operating_system", "summary", "role", "problem", "solution", "architecture", "outcomes",
    "lessons", "start_precision", "end_precision", "private_note", "status"] as const;
  for (const key of direct) payload[key] = form[key];
  for (const key of ["start_year", "start_month", "start_day", "end_year", "end_month", "end_day", "featured_order"] as const) {
    payload[key] = form[key];
  }
  for (const key of ["is_ongoing", "is_confidential", "featured", "approved"] as const) payload[key] = form[key];
  payload.technologies = form.technologies;
  payload.cover_asset_id = form.cover_asset_id;
  payload.publish_at = toUtcDateTime(form.publish_local, selected && typeof selected.publish_at === "string" ? selected.publish_at : null);
  payload.sections = form.sections
    .filter((section) => [section.slug, section.title, section.body].some((v) => v.trim()))
    .map((section, index) => ({
      ...(section.id ? { id: section.id } : {}), kind: section.kind, slug: section.slug, title: section.title,
      body: section.body, position: index, status: section.status, approved: section.approved,
      publish_at: toUtcDateTime(section.publish_local, null),
    }));
  payload.metrics = form.metrics
    .filter((metric) => [metric.label, metric.value, metric.evidence_note].some((v) => v.trim()) || metric.claim_approved)
    .map((metric, index) => ({ ...(metric.id ? { id: metric.id } : {}),
      label: metric.label, value: metric.value, evidence_note: metric.evidence_note,
      claim_approved: metric.claim_approved, position: index }));
  payload.links = form.links
    .filter((link) => [link.label, link.url].some((v) => v.trim()) || link.is_public)
    .map((link, index) => ({ ...(link.id ? { id: link.id } : {}), label: link.label,
      url: link.url, kind: link.kind, is_public: link.is_public, position: index }));
  payload.project_media = form.project_media
    .filter((media) => media.asset !== null || media.caption.trim() || media.is_confidential || media.role !== "gallery")
    .map((media, index) => ({ ...(media.id ? { id: media.id } : {}),
      asset: media.asset, role: media.role, caption: media.caption, position: index,
      is_confidential: media.is_confidential }));
  if (selected) payload.expected_revision = selected.revision;
  else payload.profile = profile;
  return payload;
}

function reorder<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const next = [...items];
  const target = index + direction;
  if (target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

const emptyTechnology = (): TechnologyForm => ({ name: "", slug: "", position: 0, status: "draft", approved: false, publish_local: "" });

type PortfolioTab = "projects" | "technologies";
const PORTFOLIO_TABS: PortfolioTab[] = ["projects", "technologies"];
function parsePortfolioTab(value: string | null): PortfolioTab {
  return PORTFOLIO_TABS.includes(value as PortfolioTab) ? (value as PortfolioTab) : "projects";
}

export function PortfolioEditor() {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const profile = Number(id);
  const tab = parsePortfolioTab(searchParams.get("tab"));
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [technologies, setTechnologies] = useState<TechnologyItem[]>([]);
  const [selected, setSelected] = useState<ProjectItem | null>(null);
  const [form, setForm] = useState<ProjectForm>(emptyProject());
  const [initial, setInitial] = useState("");
  const [techForm, setTechForm] = useState<TechnologyForm>(emptyTechnology());
  const [techSelected, setTechSelected] = useState<TechnologyItem | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const toast = useStudioToast();
  const dirty = JSON.stringify(form) !== initial;
  useUnsavedChanges(dirty);

  function setTab(next: PortfolioTab) {
    if (next === tab) return;
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    setError(""); setMessage("");
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", next);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  const loadData = useCallback(async () => Promise.all([
    studioRequest<{ results: ProjectItem[] }>(`/api/studio/portfolio-projects?profile=${profile}`),
    studioRequest<{ results: TechnologyItem[] }>(`/api/studio/portfolio-technologies?profile=${profile}`),
  ]), [profile]);

  const load = useCallback(async () => {
    try {
      const [projectData, technologyData] = await loadData();
      setProjects(projectData.results); setTechnologies(technologyData.results); setError("");
    } catch { setError("Unable to load portfolio content. Check your connection and retry."); }
    finally { setLoading(false); }
  }, [loadData]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const [projectData, technologyData] = await loadData();
        if (active) { setProjects(projectData.results); setTechnologies(technologyData.results); setError(""); }
      } catch { if (active) setError("Unable to load portfolio content. Check your connection and retry."); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [loadData]);

  function selectProject(item: ProjectItem | null) {
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    const next = item ? asProject(item) : emptyProject();
    setSelected(item); setForm(next); setInitial(JSON.stringify(next)); setPreview(null);
    setError(""); setMessage("");
  }

  function set<K extends keyof ProjectForm>(key: K, value: ProjectForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setMessage("");
    try {
      const payload = payloadFor(form, selected, profile);
      const result = selected
        ? await studioRequest<ProjectItem>(`/api/studio/portfolio-projects/${selected.id}`, "PATCH", payload)
        : await studioRequest<ProjectItem>("/api/studio/portfolio-projects", "POST", payload);
      setSelected(result); setForm(asProject(result)); setInitial(JSON.stringify(asProject(result)));
      setMessage("Saved. Public visibility still requires explicit approval, publication and a published profile.");
      toast("Project saved.");
      await load();
      await showPreview(result.id);
    } catch (reason) {
      setError(reason instanceof StudioError && reason.status === 409
        ? "This project changed elsewhere. Reload before retrying."
        : reason instanceof Error ? reason.message : "Unable to save this project.");
    } finally { setSaving(false); }
  }

  async function showPreview(projectId: number) {
    try {
      const data = await studioRequest<Preview>(`/api/studio/portfolio/projects/${projectId}/preview`);
      setPreview(data);
    } catch { setPreview({ error: "Preview is temporarily unavailable." }); }
  }

  async function archive(item: ProjectItem) {
    if (!window.confirm("Archive this case study? It will no longer appear publicly. You can still delete it permanently later.")) return;
    try {
      await studioRequest(`/api/studio/portfolio-projects/${item.id}`, "DELETE", { expected_revision: item.revision });
      if (selected?.id === item.id) { const blank = emptyProject(); setSelected(null); setForm(blank); setInitial(JSON.stringify(blank)); }
      setPreview(null); toast("Case study archived."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to archive this case study."); }
  }

  async function removeProjectPermanently(item: ProjectItem) {
    try {
      await studioRequest(`/api/studio/portfolio-projects/${item.id}`, "DELETE", {
        expected_revision: item.revision, permanent: true, confirm: true,
      });
      if (selected?.id === item.id) { const blank = emptyProject(); setSelected(null); setForm(blank); setInitial(JSON.stringify(blank)); }
      setPreview(null); toast("Case study permanently deleted."); await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete this case study permanently.");
      throw reason;
    }
  }

  async function removeTechnologyPermanently(item: TechnologyItem) {
    try {
      await studioRequest(`/api/studio/portfolio-technologies/${item.id}`, "DELETE", {
        expected_revision: item.revision, permanent: true, confirm: true,
      });
      if (techSelected?.id === item.id) { setTechSelected(null); setTechForm(emptyTechnology()); }
      toast("Technology permanently deleted."); await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete this technology permanently.");
      throw reason;
    }
  }

  async function saveTechnology(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(""); setMessage(""); setSaving(true);
    try {
      const payload = { ...techForm,
        publish_at: toUtcDateTime(techForm.publish_local,
          techSelected && typeof techSelected.publish_at === "string" ? techSelected.publish_at : null),
        ...(techSelected ? { expected_revision: techSelected.revision } : { profile }),
      };
      await studioRequest(techSelected ? `/api/studio/portfolio-technologies/${techSelected.id}` : "/api/studio/portfolio-technologies",
        techSelected ? "PATCH" : "POST", payload);
      setTechSelected(null); setTechForm(emptyTechnology()); setMessage("Technology saved.");
      toast("Technology saved."); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save this technology."); }
    finally { setSaving(false); }
  }

  if (loading) return <div className="py-20">
    <h1 className="sr-only">Portfolio case studies</h1>
    <p role="status">Loading portfolio…</p>
  </div>;

  return <div className="space-y-7">
    <Breadcrumbs items={[{ label: "Studio", href: "/admin/dashboard" }, { label: "Profiles", href: "/admin/profiles" },
      { label: "Profile", href: `/admin/profiles/${id}` }, { label: "Portfolio" }]} />
    <header><h1 className="text-3xl font-semibold">Portfolio case studies</h1>
      <p className="ds-muted mt-2">Private by default. Public claims, links and screenshots require explicit approval and ready public media.</p></header>
    <div className="ds-tabs" role="tablist" aria-label="Portfolio content types">
      {(["projects", "technologies"] as const).map((item) => <button key={item} type="button" role="tab"
        aria-selected={tab === item} className="ds-tab" data-studio-navigation onClick={() => setTab(item)}>{item === "projects" ? "Case studies" : "Technologies"}</button>)}
    </div>
    {error && <div role="alert" className="ds-card">{error} <button type="button" className="ds-link" onClick={() => void load()}>Retry</button></div>}
    {message && <p role="status" className="ds-card text-sm">{message}</p>}

    {tab === "technologies" ? <div className="grid gap-6 lg:grid-cols-2">
      <section className="ds-card"><h2 className="text-xl font-semibold">Technologies</h2>
        {!technologies.length ? <p className="ds-muted mt-4">No technologies yet.</p> : <ul className="mt-4 space-y-2">{technologies.map((item) =>
          <li key={item.id} className="rounded border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" className="ds-link" onClick={() => { setTechSelected(item); setTechForm({ name: item.name, slug: item.slug,
                position: item.position, status: item.status, approved: item.approved,
                publish_local: toLocalDateTime(typeof item.publish_at === "string" ? item.publish_at : null) }); }}>{item.name}</button>
              <StatusChip status={item.status as PublicationStatus} />
            </div>
            <div className="mt-2"><button type="button" className="ds-link text-sm" aria-label={`Archive ${item.name}`} onClick={async () => {
              if (!window.confirm(`Archive technology "${item.name}"? It will no longer appear publicly.`)) return;
              try {
                await studioRequest(`/api/studio/portfolio-technologies/${item.id}`, "DELETE", { expected_revision: item.revision });
                if (techSelected?.id === item.id) { setTechSelected(null); setTechForm(emptyTechnology()); }
                toast("Technology archived."); await load();
              } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to archive technology."); }
            }}>Archive</button>
              <PermanentDeleteButton itemName={item.name} onDelete={() => removeTechnologyPermanently(item)} />
            </div>
          </li>)}</ul>}
      </section>
      <section className="ds-card"><h2 className="text-xl font-semibold">{techSelected ? "Edit technology" : "New technology"}</h2>
        <form onSubmit={saveTechnology} className="mt-4 grid gap-3">
          <label className="ds-label">Name<input className="ds-input" value={techForm.name} onChange={(event) => setTechForm({ ...techForm, name: event.target.value })} /></label>
          <label className="ds-label">Slug<input className="ds-input" value={techForm.slug} onChange={(event) => setTechForm({ ...techForm, slug: event.target.value })} /></label>
          <label className="ds-label">Position<input className="ds-input" type="number" value={techForm.position} onChange={(event) => setTechForm({ ...techForm, position: Number(event.target.value) })} /></label>
          <label className="ds-label">Status<select className="ds-input" value={techForm.status} onChange={(event) => setTechForm({ ...techForm, status: event.target.value })}>{statuses.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={techForm.approved} onChange={(event) => setTechForm({ ...techForm, approved: event.target.checked })} />Approved</label>
          <label className="ds-label">Publish at<input className="ds-input" type="datetime-local" value={techForm.publish_local} onChange={(event) => setTechForm({ ...techForm, publish_local: event.target.value })} /></label>
          <div><button type="button" className="ds-link" onClick={() => setTechForm({ ...techForm, publish_local: nowLocalDateTime() })}>Set publish time to now</button><span className="ds-muted text-sm"> — fill with current local time, then save.</span></div>
          <button type="submit" className="ds-button ds-button-primary" disabled={saving}>Save technology</button>
        </form>
      </section>
    </div> : <>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="ds-card"><div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">Case studies</h2>
          <button type="button" className="ds-button ds-button-secondary" onClick={() => selectProject(null)}>New case study</button></div>
          {!projects.length ? <p className="ds-muted mt-4">No case studies yet.</p> : <ul className="mt-4 space-y-2">{projects.map((item) =>
            <li key={item.id} className="rounded border p-3"><div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" className="ds-link text-left" onClick={() => selectProject(item)}>{item.title || `Project ${item.id}`}</button>
              <StatusChip status={(item.status || "draft") as PublicationStatus} /></div>
              <p className="ds-muted mt-1 text-xs">Revision {item.revision}{item.is_confidential ? " · confidential" : ""}{item.featured ? " · featured" : ""}</p>
              <div className="mt-2 flex flex-wrap gap-3"><button type="button" className="ds-link text-sm" onClick={() => void showPreview(item.id)}>Preview</button>
                <button type="button" className="ds-link text-sm" onClick={() => void archive(item)}>Archive</button>
                <PermanentDeleteButton itemName={item.title} onDelete={() => removeProjectPermanently(item)} /></div>
            </li>)}</ul>}
        </section>
        <section className="ds-card"><h2 className="text-xl font-semibold">{selected ? "Edit case study" : "New private case study"}</h2>
          <form onSubmit={save} className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="ds-label">Title<input className="ds-input" value={form.title} onChange={(event) => set("title", event.target.value)} /></label>
            <label className="ds-label">Slug<input className="ds-input" value={form.slug} onChange={(event) => set("slug", event.target.value)} /></label>
            <label className="ds-label">Category<input className="ds-input" value={form.category} onChange={(event) => set("category", event.target.value)} /></label>
            <label className="ds-label">Project classification<select className="ds-input" value={form.classification} onChange={(event) => set("classification", event.target.value)}>
              <option value="creative_work">Other creative work</option><option value="software">Software application</option>
              <option value="website">Website</option><option value="web_app">Web application</option>
              <option value="mobile_app">Mobile application</option><option value="open_source">Open-source project</option>
            </select></label>
            <label className="ds-label">Application category (optional)<input className="ds-input" value={form.application_category} onChange={(event) => set("application_category", event.target.value)} /></label>
            <label className="ds-label">Operating system or platform (optional)<input className="ds-input" value={form.operating_system} onChange={(event) => set("operating_system", event.target.value)} /></label>
            <label className="ds-label">Role<input className="ds-input" value={form.role} onChange={(event) => set("role", event.target.value)} /></label>
            <label className="ds-label md:col-span-2">Summary<textarea className="ds-input min-h-20" value={form.summary} onChange={(event) => set("summary", event.target.value)} /></label>
            <label className="ds-label md:col-span-2">Problem<textarea className="ds-input min-h-20" value={form.problem} onChange={(event) => set("problem", event.target.value)} /></label>
            <label className="ds-label md:col-span-2">Solution<textarea className="ds-input min-h-20" value={form.solution} onChange={(event) => set("solution", event.target.value)} /></label>
            <label className="ds-label md:col-span-2">Architecture<textarea className="ds-input min-h-20" value={form.architecture} onChange={(event) => set("architecture", event.target.value)} /></label>
            <label className="ds-label md:col-span-2">Outcomes<textarea className="ds-input min-h-20" value={form.outcomes} onChange={(event) => set("outcomes", event.target.value)} /></label>
            <label className="ds-label md:col-span-2">Lessons<textarea className="ds-input min-h-20" value={form.lessons} onChange={(event) => set("lessons", event.target.value)} /></label>
            <label className="ds-label md:col-span-2">Private note<textarea className="ds-input min-h-16" value={form.private_note} onChange={(event) => set("private_note", event.target.value)} /></label>
            <label className="ds-label">Start precision<select className="ds-input" value={form.start_precision} onChange={(event) => { const value = event.target.value; set("start_precision", value); if (value === "" || value === "year") { set("start_month", null); set("start_day", null); } if (value === "month") set("start_day", null); }}>{precisions.map((value) => <option key={value} value={value}>{value || "Undated"}</option>)}</select></label>
            <label className="ds-label">Start year<input className="ds-input" type="number" value={form.start_year ?? ""} onChange={(event) => set("start_year", num({ value: event.target.value }, "value"))} /></label>
            {["month", "day"].includes(form.start_precision) && <label className="ds-label">Start month<input className="ds-input" type="number" min={1} max={12} value={form.start_month ?? ""} onChange={(event) => set("start_month", num({ value: event.target.value }, "value"))} /></label>}
            {form.start_precision === "day" && <label className="ds-label">Start day<input className="ds-input" type="number" min={1} max={31} value={form.start_day ?? ""} onChange={(event) => set("start_day", num({ value: event.target.value }, "value"))} /></label>}
            <label className="ds-label">End precision<select className="ds-input" value={form.end_precision} onChange={(event) => { const value = event.target.value; set("end_precision", value); if (value === "" || value === "year") { set("end_month", null); set("end_day", null); } if (value === "month") set("end_day", null); }}>{precisions.map((value) => <option key={value} value={value}>{value || "Undated"}</option>)}</select></label>
            <label className="ds-label">End year<input className="ds-input" type="number" value={form.end_year ?? ""} onChange={(event) => set("end_year", num({ value: event.target.value }, "value"))} /></label>
            {["month", "day"].includes(form.end_precision) && <label className="ds-label">End month<input className="ds-input" type="number" min={1} max={12} value={form.end_month ?? ""} onChange={(event) => set("end_month", num({ value: event.target.value }, "value"))} /></label>}
            {form.end_precision === "day" && <label className="ds-label">End day<input className="ds-input" type="number" min={1} max={31} value={form.end_day ?? ""} onChange={(event) => set("end_day", num({ value: event.target.value }, "value"))} /></label>}
            <label className="ds-label">Technologies<select className="ds-input" multiple size={4} value={form.technologies.map(String)}
              onChange={(event) => set("technologies", Array.from(event.target.selectedOptions).map((option) => Number(option.value)))}>
              {technologies.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <label className="ds-label">Featured order<input className="ds-input" type="number" value={form.featured_order} onChange={(event) => set("featured_order", Number(event.target.value))} /></label>
            {([["featured", "Featured flagship"], ["is_ongoing", "Ongoing"], ["is_confidential", "Confidential — never public"], ["approved", "Approved for publication"]] as const).map(([key, label]) =>
              <label key={key} className="flex items-center gap-2 md:col-span-2"><input type="checkbox" checked={form[key]} onChange={(event) => set(key, event.target.checked)} />{label}</label>)}
            <label className="ds-label">Status<select className="ds-input" value={form.status} onChange={(event) => set("status", event.target.value)}>{statuses.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
            <label className="ds-label">Publish at<input className="ds-input" type="datetime-local" value={form.publish_local} onChange={(event) => set("publish_local", event.target.value)} /></label>
            <div><button type="button" className="ds-link" onClick={() => set("publish_local", nowLocalDateTime())}>Set publish time to now</button><span className="ds-muted text-sm"> — fill with current local time, then save.</span></div>
            <div className="md:col-span-2 ds-card"><p className="font-semibold">Cover image</p>
              <p className="ds-muted mt-1 text-sm">Asset #{form.cover_asset_id ?? "none"}. Published projects require a ready public image.</p>
              <div className="mt-3 flex flex-wrap gap-3"><MediaLibrary onSelect={(asset: MediaAsset) => set("cover_asset_id", asset.id)} />
                <button type="button" className="ds-button ds-button-secondary" onClick={() => set("cover_asset_id", null)}>Remove cover</button></div>
            </div>
            <div className="md:col-span-2 space-y-4">
              <SectionList title="Rich sections" items={form.sections} onChange={(items) => set("sections", items)}
                empty={{ kind: "custom", slug: "", title: "", body: "", position: 0, status: "draft", approved: false, publish_local: "" }}
                render={(item, index, change) => <div className="grid gap-2 md:grid-cols-2">
                  <label className="ds-label">Kind<select className="ds-input" value={item.kind} onChange={(event) => change({ ...item, kind: event.target.value })}>{sectionKinds.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
                  <label className="ds-label">Slug<input className="ds-input" value={item.slug} onChange={(event) => change({ ...item, slug: event.target.value })} /></label>
                  <label className="ds-label md:col-span-2">Title<input className="ds-input" value={item.title} onChange={(event) => change({ ...item, title: event.target.value })} /></label>
                  <label className="ds-label md:col-span-2">Body<textarea className="ds-input min-h-20" value={item.body} onChange={(event) => change({ ...item, body: event.target.value })} /></label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={item.approved} onChange={(event) => change({ ...item, approved: event.target.checked })} />Approved</label>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={item.status === "published"} onChange={(event) => change({ ...item, status: event.target.checked ? "published" : "draft" })} />Published</label>
                </div>} />
              <SectionList title="Outcome metrics" items={form.metrics} onChange={(items) => set("metrics", items)}
                empty={{ label: "", value: "", evidence_note: "", claim_approved: false, position: 0 }}
                render={(item, _index, change) => <div className="grid gap-2 md:grid-cols-2">
                  <label className="ds-label">Label<input className="ds-input" value={item.label} onChange={(event) => change({ ...item, label: event.target.value })} /></label>
                  <label className="ds-label">Value<input className="ds-input" value={item.value} onChange={(event) => change({ ...item, value: event.target.value })} /></label>
                  <label className="ds-label md:col-span-2">Evidence note<textarea className="ds-input min-h-16" value={item.evidence_note} onChange={(event) => change({ ...item, evidence_note: event.target.value })} /></label>
                  <label className="flex items-center gap-2 md:col-span-2"><input type="checkbox" checked={item.claim_approved} onChange={(event) => change({ ...item, claim_approved: event.target.checked })} />Claim approved for public display</label>
                </div>} />
              <SectionList title="Links" items={form.links} onChange={(items) => set("links", items)}
                empty={{ label: "", url: "", kind: "other", is_public: false, position: 0 }}
                render={(item, _index, change) => <div className="grid gap-2 md:grid-cols-2">
                  <label className="ds-label">Label<input className="ds-input" value={item.label} onChange={(event) => change({ ...item, label: event.target.value })} /></label>
                  <label className="ds-label">Kind<select className="ds-input" value={item.kind} onChange={(event) => change({ ...item, kind: event.target.value })}>{linkKinds.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
                  <label className="ds-label md:col-span-2">HTTP(S) URL<input className="ds-input" value={item.url} onChange={(event) => change({ ...item, url: event.target.value })} /></label>
                  <label className="flex items-center gap-2 md:col-span-2"><input type="checkbox" checked={item.is_public} onChange={(event) => change({ ...item, is_public: event.target.checked })} />Public link</label>
                </div>} />
              <SectionList title="Gallery images" items={form.project_media} onChange={(items) => set("project_media", items)}
                empty={{ asset: null, role: "gallery", caption: "", position: 0, is_confidential: false }}
                render={(item, _index, change) => <div className="grid gap-2 md:grid-cols-2">
                  <div className="md:col-span-2"><MediaLibrary onSelect={(asset: MediaAsset) => change({ ...item, asset: asset.id })} />
                    <p className="ds-muted mt-1 text-sm">Asset #{item.asset ?? "none"}</p></div>
                  <label className="ds-label">Role<select className="ds-input" value={item.role} onChange={(event) => change({ ...item, role: event.target.value })}>{mediaRoles.map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
                  <label className="ds-label">Caption<input className="ds-input" value={item.caption} onChange={(event) => change({ ...item, caption: event.target.value })} /></label>
                  <label className="flex items-center gap-2 md:col-span-2"><input type="checkbox" checked={item.is_confidential} onChange={(event) => change({ ...item, is_confidential: event.target.checked })} />Confidential screenshot — never public</label>
                </div>} />
            </div>
            <div className="flex flex-wrap items-center gap-3 md:col-span-2"><button type="submit" className="ds-button ds-button-primary" disabled={saving || !dirty}>{saving ? "Saving…" : "Save case study"}</button>
              {dirty && <span className="ds-muted text-sm">Unsaved changes</span>}
              {selected && <button type="button" className="ds-button ds-button-secondary" onClick={() => void showPreview(selected.id)}>Refresh preview</button>}</div>
          </form>
        </section>
      </div>
      {preview && <section className="ds-card" aria-label="Case study preview"><h2 className="text-xl font-semibold">Preview</h2>
        {typeof preview.error === "string" ? <p role="alert" className="ds-muted mt-2">{preview.error}</p> : <>
          <p className="ds-muted mt-2 text-xs font-bold uppercase tracking-[.14em]">{str(preview, "category")}</p>
          <h3 className="mt-2 text-2xl font-semibold">{str(preview, "title")}</h3>
          <p className="ds-muted mt-2">{str(preview, "summary")}</p>
          <p className="ds-muted mt-3 text-sm">Status: {str(preview, "status") || str({ status: "draft" }, "status")}</p>
          {Array.isArray(preview.sections) && preview.sections.length > 0 && <ul className="mt-4 grid gap-3">
            {entries(preview.sections).map((section) => <li key={str(section, "slug")}><strong>{str(section, "title")}</strong>
              <p className="ds-muted mt-1 whitespace-pre-wrap">{str(section, "body")}</p></li>)}</ul>}
          {Array.isArray(preview.metrics) && preview.metrics.length > 0 && <ul className="career-tags mt-4">
            {entries(preview.metrics).map((metric) => <li key={str(metric, "label")}>{str(metric, "label")}: {str(metric, "value")}</li>)}</ul>}
          <p className="ds-muted mt-4 text-sm">Preview excludes private notes, unapproved claims, private links and confidential screenshots.</p>
        </>}
      </section>}
      <p className="text-sm"><Link className="ds-link" href="/portfolio">View public portfolio</Link></p>
    </>}
  </div>;
}

function SectionList<T extends { id?: number; position: number }>({ title, items, onChange, empty, render }: {
  title: string; items: T[]; onChange: (items: T[]) => void; empty: T;
  render: (item: T, index: number, change: (item: T) => void) => ReactNode;
}) {
  return <section className="ds-card"><div className="flex flex-wrap items-center justify-between gap-2">
    <h3 className="font-semibold">{title}</h3>
    <button type="button" className="ds-button ds-button-secondary" onClick={() => onChange([...items, { ...empty, position: items.length }])}>Add</button>
  </div>
    {!items.length ? <p className="ds-muted mt-2 text-sm">None.</p> : <ol className="mt-3 space-y-3">{items.map((item, index) =>
      <li key={item.id ?? `new-${index}`} className="rounded border p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="ds-muted text-xs">Position {index + 1}</span>
          <span className="flex gap-3"><button type="button" className="ds-link text-sm" disabled={index === 0} onClick={() => onChange(reorder(items, index, -1))}>Move up</button>
            <button type="button" className="ds-link text-sm" disabled={index === items.length - 1} onClick={() => onChange(reorder(items, index, 1))}>Move down</button>
            <button type="button" className="ds-link text-sm" onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></span>
        </div>
        {render(item, index, (next) => onChange(items.map((current, itemIndex) => itemIndex === index ? next : current)))}
      </li>)}</ol>}
  </section>;
}
