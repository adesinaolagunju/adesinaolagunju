"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { EditorShell, type EditorActions } from "@/components/admin/ui/editor-shell";
import { DateWithPrecision, Select, TextArea, TextField, Toggle } from "@/components/admin/ui/fields";
import { ImageField } from "@/components/admin/ui/image-field";
import { MoreOptions } from "@/components/admin/ui/more-options";
import { SlugField } from "@/components/admin/ui/slug";
import { useStudioToast } from "@/components/admin/studio-shell";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import type { MediaAsset } from "@/components/admin/media-library";
import { CLASSIFICATIONS, SECTION_PRESETS, linkValue, payloadFor, projectFrom, withLinkValue, type Image, type Link as LinkItem, type Metric, type Project, type Section } from "@/components/admin/work/project-model";
import { StudioError, studioRequest } from "@/lib/studio-client";

type Technology = { id: number; name: string; slug: string; status: string; revision: number };

export function WorkEditor({ id }: { id?: number }) {
  return <ConfirmProvider><WorkEditorBody id={id} /></ConfirmProvider>;
}

function WorkEditorBody({ id }: { id?: number }) {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [initial, setInitial] = useState("");
  const [profileId, setProfileId] = useState<number | null>(null);
  const [technologies, setTechnologies] = useState<Technology[]>([]);
  const [newTech, setNewTech] = useState("");
  const [cover, setCover] = useState<MediaAsset | null>(null);
  const [media, setMedia] = useState<Map<number, MediaAsset>>(new Map());
  const [manualSlug, setManualSlug] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [preset, setPreset] = useState(0);
  const [status, setStatus] = useState<string>("draft");
  const [publishAt, setPublishAt] = useState<string | null>(null);
  const dirty = project !== null && JSON.stringify(project) !== initial;

  const load = useCallback(async () => {
    setFormError("");
    try {
      const profiles = await studioRequest<{ results: { id: number }[] }>("/api/studio/profiles");
      const tech = await studioRequest<{ results: Technology[] }>(`/api/studio/portfolio-technologies?profile=${profiles.results[0]?.id ?? 0}`);
      const index = await loadMediaIndex().catch(() => new Map<number, MediaAsset>());
      const raw = id ? await studioRequest<Record<string, unknown>>(`/api/studio/portfolio-projects/${id}`) : null;
      const coverId = raw && typeof raw.attached_cover_asset_id === "number" ? raw.attached_cover_asset_id : null;
      const next = raw ? projectFrom(raw, coverId) : { ...projectFrom({}, null), status: "draft" };
      setProfileId(profiles.results[0]?.id ?? null);
      setTechnologies(tech.results);
      setMedia(index);
      setCover(coverId ? index.get(coverId) ?? null : null);
      setProject(next);
      setInitial(JSON.stringify(next));
      setStatus(next.status);
      setPublishAt(raw && typeof raw.publish_at === "string" ? raw.publish_at : null);
      setManualSlug(Boolean(raw));
      setConflict(false);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Unable to load this case study. Check your connection and retry.");
    }
  }, [id]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  function set<K extends keyof Project>(key: K, value: Project[K]) {
    setProject((current) => (current ? { ...current, [key]: value } : current));
    setErrors((current) => ({ ...current, [String(key)]: [] }));
  }

  async function save(nextStatus: string, nextPublishAt: string | null) {
    if (!project || busy) return;
    setBusy(true); setFormError(""); setErrors({});
    const body = { ...payloadFor({ ...project, status: nextStatus, publish_local: nextPublishAt ?? "" }, profileId ?? 0), status: nextStatus,
      publish_at: nextPublishAt ? new Date(nextPublishAt).toISOString() : null };
    try {
      const saved = id
        ? await studioRequest<Record<string, unknown>>(`/api/studio/portfolio-projects/${id}`, "PATCH", body)
        : await studioRequest<Record<string, unknown>>("/api/studio/portfolio-projects", "POST", body);
      const next = projectFrom(saved, typeof saved.attached_cover_asset_id === "number" ? saved.attached_cover_asset_id : project.cover_asset_id);
      setProject(next); setInitial(JSON.stringify(next)); setStatus(next.status);
      setPublishAt(typeof saved.publish_at === "string" ? saved.publish_at : null);
      if (!id && typeof saved.id === "number") window.history.replaceState(null, "", `/admin/work/${saved.id}`);
      toast(nextStatus === "published" ? "Case study published." : nextStatus === "draft" ? "Draft saved." : "Saved.");
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setConflict(true);
      else if (reason instanceof StudioError && reason.fields) { setErrors(reason.fields); setFormError("Please correct the highlighted fields."); }
      else setFormError(reason instanceof Error ? reason.message : "Unable to save this case study.");
    } finally { setBusy(false); }
  }

  async function addTechnology() {
    const name = newTech.trim();
    if (!name || !profileId) return;
    try {
      const created = await studioRequest<Technology>("/api/studio/portfolio-technologies", "POST", { profile: profileId, name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""), position: technologies.length, status: "published", publish_at: null });
      setTechnologies((current) => [...current, created]);
      if (project) set("technologies", [...project.technologies, created.id]);
      setNewTech("");
    } catch { setFormError("Unable to add this technology."); }
  }

  function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
    const target = index + direction;
    if (target < 0 || target >= items.length) return items;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  }

  async function archive() {
    if (!id || !project || !(await confirm({ title: `Archive “${project.title}”?`, description: "It will no longer be public. You can restore it later.", confirmLabel: "Archive case study", destructive: true }))) return;
    await studioRequest(`/api/studio/portfolio-projects/${id}`, "DELETE", { expected_revision: project.revision });
    router.push("/admin/work");
  }

  if (!project) return <p role="status" className="ds-muted">{formError || "Loading the case study…"}</p>;
  const live = status === "published" && (!publishAt || new Date(publishAt) <= new Date());
  const actions: EditorActions = {
    saveDraft: () => void save("draft", null),
    publish: () => void save("published", null),
    unpublish: async () => { if (await confirm({ title: "Unpublish this case study?", description: "It leaves the public site and is kept as a draft.", confirmLabel: "Unpublish", destructive: true })) void save("draft", null); },
    schedule: (local) => void save("published", local),
    preview: id ? () => window.open(`/admin/work/${id}/preview`, "_blank", "noopener,noreferrer") : undefined,
    viewOnSite: id && status === "published" ? `/work/${project.slug}` : null,
  };
  const liveUrl = linkValue(project, "demo");
  const repoUrl = linkValue(project, "repository");
  const sectionsOnForm = project.sections;

  return <>
    <nav aria-label="Breadcrumb" className="mb-4 text-sm"><Link className="ds-link" href="/admin/work">← Work</Link></nav>
    <EditorShell title={id ? project.title || "Untitled case study" : "New case study"} status={status} publishAt={publishAt} live={live} dirty={dirty} busy={busy} actions={actions}>
      {formError && <p role="alert" className="ds-card text-sm">{formError}</p>}
      <form className="grid gap-6" onSubmit={(event: FormEvent<HTMLFormElement>) => event.preventDefault()} aria-label="Case study">
        <TextField label="Title" required maxLength={200} value={project.title} error={errors.title?.[0]} onChange={(event) => { set("title", event.target.value); if (!manualSlug) set("slug", event.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")); }} />
        <TextArea label="Summary" hint="One or two sentences. Shown on the Work list." maxLength={1200} value={project.summary} error={errors.summary?.[0]} onChange={(event) => set("summary", event.target.value)} />
        <TextField label="Your role" maxLength={200} value={project.role} error={errors.role?.[0]} onChange={(event) => set("role", event.target.value)} />
        <Select label="Work type" hint="Shown as a badge on the case study and in the Work list." value={project.work_type} error={errors.work_type?.[0]} onChange={(event) => set("work_type", event.target.value)}>
          <option value="independent">Independent</option><option value="team">Team</option><option value="client">Client</option></Select>
        <div className="grid gap-4 sm:grid-cols-2">
          <DateWithPrecision label="Start" value={project.start} onChange={(value) => set("start", value)} error={errors.start_year?.[0]} />
          <DateWithPrecision label="End" value={project.end} onChange={(value) => set("end", value)} error={errors.end_year?.[0]} />
        </div>
        <Toggle label="Ongoing" hint="No end date: the case study is still in progress." checked={project.is_ongoing} onChange={(value) => set("is_ongoing", value)} />
        <ImageField id="work-cover" label="Cover image" value={cover} hint="Used for the case study card and link previews." error={errors.cover_asset_id?.[0]}
          onChange={(asset) => { setCover(asset); set("cover_asset_id", asset?.id ?? null); }} />
        <TextField label="Live URL" type="url" value={liveUrl} error={errors.links?.[0]} onChange={(event) => set("links", withLinkValue(project, "demo", event.target.value).links)} />
        <TextField label="Repository URL" type="url" value={repoUrl} onChange={(event) => set("links", withLinkValue(project, "repository", event.target.value).links)} />

        <fieldset className="grid gap-2">
          <legend className="ds-label">Technologies</legend>
          <div className="flex flex-wrap gap-2">{technologies.map((tech) => <label key={tech.id} className="ds-check flex items-center gap-2 rounded-full border px-3 py-1">
            <input type="checkbox" checked={project.technologies.includes(tech.id)} onChange={(event) => set("technologies", event.target.checked ? [...project.technologies, tech.id] : project.technologies.filter((value) => value !== tech.id))} />
            {tech.name}</label>)}</div>
          <div className="flex flex-wrap items-end gap-2">
            <TextField label="New technology" maxLength={80} value={newTech} onChange={(event) => setNewTech(event.target.value)} />
            <button type="button" className="ds-button ds-button-secondary" disabled={!newTech.trim()} onClick={() => void addTechnology()}>Add technology</button>
          </div>
        </fieldset>

        <section aria-labelledby="sections-heading" className="grid gap-4">
          <h2 id="sections-heading" className="text-xl font-semibold">Case study sections</h2>
          <p className="ds-muted text-sm">Every section is optional. Only sections with text are shown, in this order.</p>
          {sectionsOnForm.map((section, index) => <div key={`${section.kind}-${index}`} className="ds-card grid gap-3">
            <TextField label={`Section title ${index + 1}`} maxLength={160} value={section.title} onChange={(event) => set("sections", sectionsOnForm.map((item, at) => (at === index ? { ...item, title: event.target.value } : item)))} />
            <TextArea label={`${section.title || "Section"} text`} maxLength={8000} value={section.body} onChange={(event) => set("sections", sectionsOnForm.map((item, at) => (at === index ? { ...item, body: event.target.value } : item)))} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="ds-button ds-button-secondary" disabled={index === 0} onClick={() => set("sections", moveItem(sectionsOnForm, index, -1))}>Move up<span className="sr-only"> {section.title}</span></button>
              <button type="button" className="ds-button ds-button-secondary" disabled={index === sectionsOnForm.length - 1} onClick={() => set("sections", moveItem(sectionsOnForm, index, 1))}>Move down<span className="sr-only"> {section.title}</span></button>
              <button type="button" className="ds-button ds-button-secondary" onClick={() => set("sections", sectionsOnForm.filter((_, at) => at !== index))}>Remove<span className="sr-only"> {section.title}</span></button>
            </div>
          </div>)}
          <div className="flex flex-wrap items-end gap-2">
            <Select label="Add a section" value={String(preset)} onChange={(event) => setPreset(Number(event.target.value))}>
              {SECTION_PRESETS.map((item, index) => <option key={item.title} value={index}>{item.label}</option>)}</Select>
            <button type="button" className="ds-button ds-button-secondary" onClick={() => { const item = SECTION_PRESETS[preset]; const section: Section = { kind: item.kind, slug: item.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"), title: item.title, body: "", position: sectionsOnForm.length, status: "draft" }; set("sections", [...sectionsOnForm, section]); }}>Add section</button>
          </div>
        </section>

        <section aria-labelledby="metrics-heading" className="grid gap-4">
          <h2 id="metrics-heading" className="text-xl font-semibold">Metrics</h2>
          {project.metrics.map((metric, index) => <div key={index} className="ds-card grid gap-3">
            <TextField label={`Metric ${index + 1} claim`} maxLength={160} value={metric.label} onChange={(event) => set("metrics", project.metrics.map((item, at) => (at === index ? { ...item, label: event.target.value } : item)))} />
            <TextField label={`Metric ${index + 1} value`} maxLength={160} value={metric.value} onChange={(event) => set("metrics", project.metrics.map((item, at) => (at === index ? { ...item, value: event.target.value } : item)))} />
            <TextArea label={`Metric ${index + 1} evidence note`} hint="Where the figure comes from." maxLength={2000} value={metric.evidence_note} onChange={(event) => set("metrics", project.metrics.map((item, at) => (at === index ? { ...item, evidence_note: event.target.value } : item)))} />
            <Toggle label="Approved claim" hint="Only approved claims with evidence appear publicly." checked={metric.claim_approved} onChange={(value) => set("metrics", project.metrics.map((item, at) => (at === index ? { ...item, claim_approved: value } : item)))} />
            <div><button type="button" className="ds-link text-sm text-red-700" onClick={() => set("metrics", project.metrics.filter((_, at) => at !== index))}>Remove metric {index + 1}</button></div>
          </div>)}
          <div><button type="button" className="ds-button ds-button-secondary" onClick={() => set("metrics", [...project.metrics, { label: "", value: "", evidence_note: "", claim_approved: false, position: project.metrics.length } as Metric])}>Add metric</button></div>
        </section>

        <section aria-labelledby="links-heading" className="grid gap-4">
          <h2 id="links-heading" className="text-xl font-semibold">Links</h2>
          {project.links.map((link, index) => <div key={index} className="ds-card grid gap-3 sm:grid-cols-2">
            <TextField label={`Link ${index + 1} label`} maxLength={160} value={link.label} onChange={(event) => set("links", project.links.map((item, at) => (at === index ? { ...item, label: event.target.value } : item)))} />
            <TextField label={`Link ${index + 1} address`} type="url" value={link.url} onChange={(event) => set("links", project.links.map((item, at) => (at === index ? { ...item, url: event.target.value } : item)))} />
            <Select label={`Link ${index + 1} kind`} value={link.kind} onChange={(event) => set("links", project.links.map((item, at) => (at === index ? { ...item, kind: event.target.value } : item)))}>
              <option value="repository">Repository</option><option value="demo">Live site</option><option value="writeup">Write-up</option><option value="other">Other</option></Select>
            <Toggle label="Public" checked={link.is_public} onChange={(value) => set("links", project.links.map((item, at) => (at === index ? { ...item, is_public: value } : item)))} />
            <div><button type="button" className="ds-link text-sm text-red-700" onClick={() => set("links", project.links.filter((_, at) => at !== index))}>Remove link {index + 1}</button></div>
          </div>)}
          <div><button type="button" className="ds-button ds-button-secondary" onClick={() => set("links", [...project.links, { label: "", url: "", kind: "other", is_public: false, position: project.links.length } as LinkItem])}>Add link</button></div>
        </section>

        <section aria-labelledby="images-heading" className="grid gap-4">
          <h2 id="images-heading" className="text-xl font-semibold">Images</h2>
          {project.images.map((image: Image, index) => <div key={index} className="ds-card grid gap-3">
            <ImageField id={`work-image-${index}`} label={`Image ${index + 1}`} value={image.asset ? media.get(image.asset) ?? null : null}
              onChange={(asset) => set("images", project.images.map((item, at) => (at === index ? { ...item, asset: asset?.id ?? null } : item)))} />
            <TextField label={`Image ${index + 1} caption`} maxLength={500} value={image.caption} onChange={(event) => set("images", project.images.map((item, at) => (at === index ? { ...item, caption: event.target.value } : item)))} />
            <Select label={`Image ${index + 1} role`} value={image.role} onChange={(event) => set("images", project.images.map((item, at) => (at === index ? { ...item, role: event.target.value } : item)))}>
              <option value="gallery">Gallery</option><option value="cover">Cover</option><option value="architecture">Architecture</option></Select>
            <div><button type="button" className="ds-link text-sm text-red-700" onClick={() => set("images", project.images.filter((_, at) => at !== index))}>Remove image {index + 1}</button></div>
          </div>)}
          <div><button type="button" className="ds-button ds-button-secondary" onClick={() => set("images", [...project.images, { asset: null, role: "gallery", caption: "", position: project.images.length, is_confidential: false } as Image])}>Add image</button></div>
        </section>

        <MoreOptions>
          <SlugField title={project.title} value={project.slug} manual={manualSlug} error={errors.slug?.[0]} onChange={(value, manual) => { set("slug", value); setManualSlug(manual); }} />
          <TextField label="Search title" hint="Leave empty to use the title. About 70 characters." maxLength={70} value={project.meta_title} error={errors.meta_title?.[0]} onChange={(event) => set("meta_title", event.target.value)} />
          <TextArea label="Search description" hint={`Target about 160 characters. ${project.meta_description.length}/160.`} maxLength={160} value={project.meta_description} error={errors.meta_description?.[0]} onChange={(event) => set("meta_description", event.target.value)} />
          <Select label="Kind of work" value={project.classification} onChange={(event) => set("classification", event.target.value)}>
            {CLASSIFICATIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select>
          <Toggle label="Featured" checked={project.featured} onChange={(value) => set("featured", value)} />
          <TextField label="Featured order" type="number" min={0} value={String(project.featured_order)} onChange={(event) => set("featured_order", Number(event.target.value))} />
          <Toggle label="Confidential" hint="Confidential case studies are not shown publicly, and their images are hidden." checked={project.is_confidential} onChange={(value) => set("is_confidential", value)} />
          <TextArea label="Private note" hint="Never shown publicly." value={project.private_note} onChange={(event) => set("private_note", event.target.value)} />
        </MoreOptions>

        {id && <div><button type="button" className="ds-button studio-danger-button" onClick={() => void archive()}>Archive case study</button></div>}
      </form>
    </EditorShell>
    <ConflictDialog open={conflict} unsaved={project} onReload={() => void load()} onClose={() => setConflict(false)} />
  </>;
}
