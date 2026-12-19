"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { EditorShell, type EditorActions } from "@/components/admin/ui/editor-shell";
import { DateWithPrecision, Select, TextArea, TextField, Toggle } from "@/components/admin/ui/fields";
import { ImageField } from "@/components/admin/ui/image-field";
import { BusyButton } from "@/components/admin/ui/busy-button";
import { SkillChips, byLetter, type SkillItem } from "@/components/admin/ui/skill-chips";
import { MoreOptions } from "@/components/admin/ui/more-options";
import { ChecksList, PanelCard, SearchPreview, SocialPreview } from "@/components/admin/ui/side-panel";
import { draftSections, workChecks } from "@/lib/editor-checks";
import { clearDraft, draftTime, useDraftRecovery } from "@/lib/draft-recovery";
import { SlugField } from "@/components/admin/ui/slug";
import { useStudioToast } from "@/components/admin/studio-shell";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import { safeImageUrl, type MediaAsset } from "@/components/admin/media-library";
import { CLASSIFICATIONS, SECTION_PRESETS, linkValue, payloadFor, projectFrom, withLinkValue, type Image, type Link as LinkItem, type Metric, type Project, type Section } from "@/components/admin/work/project-model";
import { StudioError, studioRequest, describeFieldErrors } from "@/lib/studio-client";
import { slugify, uniqueSlug } from "@/lib/slug";


/** Fields with a box on screen; problems with any other field are described in words. */
const ON_SCREEN = new Set(["title", "summary", "categories", "role", "work_type", "start_year", "end_year", "cover_asset_id", "links"]);

export function WorkEditor({ id }: { id?: number }) {
  return <ConfirmProvider><WorkEditorBody id={id} /></ConfirmProvider>;
}

function WorkEditorBody({ id: routeId }: { id?: number }) {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const router = useRouter();
  // The case study's id: from the address, or from the first save of a new one (later saves update it).
  const [id, setId] = useState<number | undefined>(routeId);
  const [project, setProject] = useState<Project | null>(null);
  const [initial, setInitial] = useState("");
  const [profileId, setProfileId] = useState<number | null>(null);
  // Technologies are skills: the same list as Experience › Skills.
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [groups, setGroups] = useState<SkillItem[]>([]);
  // Category: one of the skill groups, or a new group made here.
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [categoryBusy, setCategoryBusy] = useState(false);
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
  // Phase R9: goes up after every save, so the preview beside the form reloads.
  const [savedCount, setSavedCount] = useState(0);
  const dirty = project !== null && JSON.stringify(project) !== initial;
  // Phase R9: unsaved edits are kept in this browser and offered back when the editor opens again.
  const draftKey = project ? `work:${id ?? "new"}` : null;
  const recovery = useDraftRecovery<Project>(draftKey, project, initial, dirty, project?.revision ?? null);

  const load = useCallback(async () => {
    setFormError("");
    try {
      const profiles = await studioRequest<{ results: { id: number }[] }>("/api/studio/profiles");
      const profile = profiles.results[0]?.id ?? 0;
      const [skillList, groupList] = await Promise.all([
        studioRequest<{ results: SkillItem[] }>(`/api/studio/career-skills?profile=${profile}`),
        studioRequest<{ results: SkillItem[] }>(`/api/studio/career-skill-groups?profile=${profile}`),
      ]);
      const index = await loadMediaIndex().catch(() => new Map<number, MediaAsset>());
      const raw = routeId ? await studioRequest<Record<string, unknown>>(`/api/studio/portfolio-projects/${routeId}`) : null;
      const coverId = raw && typeof raw.attached_cover_asset_id === "number" ? raw.attached_cover_asset_id : null;
      const next = raw ? projectFrom(raw, coverId) : { ...projectFrom({}, null), status: "draft" };
      setProfileId(profiles.results[0]?.id ?? null);
      setSkills(skillList.results); setGroups(groupList.results);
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
  }, [routeId]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  function set<K extends keyof Project>(key: K, value: Project[K]) {
    setProject((current) => (current ? { ...current, [key]: value } : current));
    setErrors((current) => ({ ...current, [String(key)]: [] }));
  }

  /** Makes the typed category a skill group (or reuses one with that name) and ticks it. */
  async function createCategory() {
    const name = (newCategory ?? "").replace(/\s+/g, " ").trim();
    if (!name || !profileId || categoryBusy) return;
    const known = groups.find((group) => group.name.toLowerCase() === name.toLowerCase());
    const tick = (groupId: number) => setProject((current) => current && !current.categories.includes(groupId) ? { ...current, categories: [...current.categories, groupId] } : current);
    if (known) { tick(known.id); setNewCategory(null); return; }
    setCategoryBusy(true);
    try {
      const created = await studioRequest<SkillItem>("/api/studio/career-skill-groups", "POST", { profile: profileId, name,
        slug: uniqueSlug(slugify(name).slice(0, 110) || "group", groups.map((group) => String((group as SkillItem & { slug?: string }).slug ?? ""))), position: groups.length });
      setGroups((current) => [...current, created]);
      tick(created.id); setNewCategory(null);
      setErrors((current) => ({ ...current, categories: [] }));
      toast(`Category “${created.name}” created.`);
    } catch (reason) {
      setErrors((current) => ({ ...current, categories: [reason instanceof StudioError && reason.fields ? describeFieldErrors(reason.fields) : reason instanceof Error ? reason.message : "Unable to create the category."] }));
    } finally { setCategoryBusy(false); }
  }

  /** Shows field problems: each one beside its field, the first one scrolled into view, and in words any that have no field on screen. */
  function showProblems(fields: Record<string, string[]>) {
    setErrors(fields);
    const hidden = Object.entries(fields).filter(([name]) => !ON_SCREEN.has(name));
    const words = hidden.map(([name, messages]) => name === "non_field_errors" && messages.some((message) => message.includes("already in use"))
      ? "Another case study already uses this address (slug). Change the title, or the slug under More options."
      : describeFieldErrors({ [name]: messages })).join(" ");
    setFormError(hidden.length && !Object.keys(fields).some((name) => ON_SCREEN.has(name)) ? words
      : `Please correct the highlighted fields.${words ? ` ${words}` : ""}`);
    window.requestAnimationFrame(() => {
      const first = document.querySelector<HTMLElement>('form[aria-label="Case study"] input[aria-invalid="true"], form[aria-label="Case study"] textarea[aria-invalid="true"], form[aria-label="Case study"] select[aria-invalid="true"], form[aria-label="Case study"] fieldset[aria-invalid="true"] button');
      if (typeof first?.scrollIntoView === "function") first.scrollIntoView({ block: "center", behavior: "smooth" });
      first?.focus({ preventScroll: true });
    });
  }

  /** `stay`: Ctrl+S keeps the page open after saving a published case study (the buttons return to the list). */
  async function save(nextStatus: string, nextPublishAt: string | null, { stay = false }: { stay?: boolean } = {}) {
    if (!project || busy) return;
    // The backend requires these; say so before sending.
    const missing: Record<string, string[]> = {};
    if (!project.title.trim()) missing.title = ["Enter a title."];
    if (!project.categories.length) missing.categories = [newCategory !== null ? "Create the new category first, or tick one from the list." : "Tick at least one category, or create a new one."];
    if (!project.role.trim()) missing.role = ["Enter your role on this project."];
    if (Object.keys(missing).length) { showProblems(missing); return; }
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
      if (!id && typeof saved.id === "number") { setId(saved.id); window.history.replaceState(null, "", `/admin/work/${saved.id}`); }
      setSavedCount((value) => value + 1);
      recovery.clear(); clearDraft("work:new");
      toast(stay ? "Saved." : nextStatus === "published" ? "Case study published." : nextStatus === "draft" ? "Draft saved." : "Saved.");
      // Once it is published (or updated while published, or scheduled), go back to the list of case studies.
      if (nextStatus === "published" && !stay) { setInitial(JSON.stringify(next)); router.push("/admin/work"); }
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) setConflict(true);
      else if (reason instanceof StudioError && reason.fields) showProblems(reason.fields);
      else setFormError(reason instanceof Error ? reason.message : "Unable to save this case study.");
    } finally { setBusy(false); }
  }


  function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
    const target = index + direction;
    if (target < 0 || target >= items.length) return items;
    const next = [...items];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  }

  async function remove() {
    if (!id || !project || !(await confirm({ title: `Delete “${project.title}”?`, description: "The case study is removed. This cannot be undone.", confirmLabel: "Delete case study", destructive: true }))) return;
    setBusy(true);
    try {
      await studioRequest(`/api/studio/portfolio-projects/${id}`, "DELETE", { expected_revision: project.revision, permanent: true, confirm: true });
      recovery.clear();
      router.push("/admin/work");
    } catch (reason) { setFormError(reason instanceof Error ? reason.message : "Unable to delete this case study."); }
    finally { setBusy(false); }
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
    // Keeps the status and any scheduled time; stays on the page.
    keySave: () => void save(status, status === "published" ? project.publish_local || null : null, { stay: true }),
  };
  const drafts = draftSections(project.sections);
  const publishSections = () => set("sections", project.sections.map((section) => section.body.trim() ? { ...section, status: "published" } : section));
  const host = typeof window === "undefined" ? "" : window.location.host;
  const details = <>
    <PanelCard title="Checks"><ChecksList checks={workChecks(project, cover)} actions={drafts ? {
      sections: <button type="button" className="ds-link text-sm" onClick={publishSections}>Show all sections on the page</button> } : {}} /></PanelCard>
    <PanelCard title="Cover">
      <ImageField id="work-cover" label="Cover image" value={cover} hint="Used for the case study card and link previews." error={errors.cover_asset_id?.[0]}
        onChange={(asset) => { setCover(asset); set("cover_asset_id", asset?.id ?? null); }} />
    </PanelCard>
    <PanelCard title="Homepage">
      <Toggle label="Featured" hint="Featured case studies are shown on the homepage." checked={project.featured} onChange={(value) => set("featured", value)} />
      {project.featured && <TextField label="Featured order" hint="Lower numbers come first." type="number" min={0} value={String(project.featured_order)} onChange={(event) => set("featured_order", Number(event.target.value))} />}
    </PanelCard>
    <PanelCard title="Search and sharing">
      <TextField label="Search title" hint="Leave empty to use the title. About 70 characters." maxLength={70} value={project.meta_title} error={errors.meta_title?.[0]} onChange={(event) => set("meta_title", event.target.value)} />
      <TextArea label="Search description" hint={`Leave empty to use the summary. ${project.meta_description.length}/160.`} maxLength={160} value={project.meta_description} error={errors.meta_description?.[0]} onChange={(event) => set("meta_description", event.target.value)} />
      <SearchPreview title={project.meta_title || project.title} url={`${host}/work/${project.slug || "…"}`} description={project.meta_description || project.summary} />
      <SocialPreview image={cover ? safeImageUrl(cover.url) : null} domain={host} title={project.meta_title || project.title} description={project.meta_description || project.summary} />
    </PanelCard>
  </>;
  const liveUrl = linkValue(project, "demo");
  const repoUrl = linkValue(project, "repository");
  const sectionsOnForm = project.sections;

  return <>
    <nav aria-label="Breadcrumb" className="mb-4 text-sm"><Link className="ds-link" href="/admin/work">← Work</Link></nav>
    <EditorShell title={id ? project.title || "Untitled case study" : "New case study"} status={status} publishAt={publishAt} live={live} dirty={dirty} busy={busy} actions={actions}
      panel={{ details, previewSrc: id ? `/admin/embed/work/${id}` : null, previewVersion: savedCount }}>
      {formError && <p role="alert" className="ds-card text-sm">{formError}</p>}
      {recovery.found && <section className="draft-recovery" aria-labelledby="draft-recovery-heading">
        <h2 id="draft-recovery-heading" className="font-semibold">Unsaved changes found</h2>
        <p className="text-sm">This browser kept changes to this case study that were not saved ({draftTime(recovery.found.savedAt)}).
          {recovery.found.revision !== (project.revision ?? null) && " It has been saved since then: restoring replaces those saved changes with your copy until you save again."}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="ds-button ds-button-primary" onClick={() => {
            const value = recovery.found!.value;
            setProject(value); setCover(value.cover_asset_id ? media.get(value.cover_asset_id) ?? cover : null); recovery.dismiss(false);
            toast("Unsaved changes restored. Save to keep them.");
          }}>Restore them</button>
          <button type="button" className="ds-button ds-button-secondary" onClick={() => recovery.dismiss(true)}>Discard</button>
        </div>
      </section>}
      <form className="grid gap-6" onSubmit={(event: FormEvent<HTMLFormElement>) => event.preventDefault()} aria-label="Case study">
        <TextField label="Title" required maxLength={200} value={project.title} error={errors.title?.[0]} onChange={(event) => { set("title", event.target.value); if (!manualSlug) set("slug", event.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")); }} />
        <TextArea label="Summary" hint="One or two sentences. Shown on the Work list." maxLength={1200} value={project.summary} error={errors.summary?.[0]} onChange={(event) => set("summary", event.target.value)} />
        <fieldset className="grid gap-2" aria-invalid={errors.categories?.[0] ? true : undefined} aria-describedby="work-categories-help">
          <legend className="ds-label"><span>Categories<span aria-hidden="true" className="text-danger"> *</span><span className="sr-only"> (required, one or more)</span></span></legend>
          <p id="work-categories-help" className="ds-muted text-xs">Tick one or more. They group case studies on the Work page; the categories are your skill groups.</p>
          {groups.length === 0 ? <p className="ds-muted text-sm">No categories yet. Create one below.</p> :
            <div className="grid gap-2">{byLetter(groups).map((section) => <div key={section.letter} role="group" aria-label={`Categories starting with ${section.letter}`} className="studio-letter-row">
              <span className="studio-letter" aria-hidden="true">{section.letter}</span>
              <div className="flex flex-wrap gap-2">{section.items.map((group) => <label key={group.id} className="career-badge">
              <input type="checkbox" className="mr-1" aria-invalid={errors.categories?.[0] ? true : undefined} checked={project.categories.includes(group.id)}
                onChange={(event) => { set("categories", event.target.checked ? [...project.categories, group.id] : project.categories.filter((value) => value !== group.id));
                  setErrors((current) => ({ ...current, categories: [] })); }} />{group.name}</label>)}</div>
            </div>)}</div>}
          {errors.categories?.[0] && <p role="alert" className="text-sm text-danger">{errors.categories[0]}</p>}
          {newCategory === null ? <div><button type="button" className="ds-link text-sm" onClick={() => setNewCategory("")}>+ New category</button></div>
            : <div className="flex flex-wrap items-end gap-2" role="group" aria-label="New category">
              <div className="min-w-60 flex-1"><TextField label="New category name" required maxLength={160} value={newCategory} autoFocus
                onChange={(event) => setNewCategory(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void createCategory(); } }} /></div>
              <BusyButton className="ds-button ds-button-primary" busy={categoryBusy} busyText="Creating…" disabled={!newCategory.trim()} onClick={() => void createCategory()}>Create category</BusyButton>
              <button type="button" className="ds-button ds-button-secondary" disabled={categoryBusy} onClick={() => setNewCategory(null)}>Cancel</button>
            </div>}
        </fieldset>
        <TextField label="Your role" required maxLength={200} value={project.role} error={errors.role?.[0]} onChange={(event) => set("role", event.target.value)} />
        <Select label="Work type" hint="Shown as a badge on the case study and in the Work list." value={project.work_type} error={errors.work_type?.[0]} onChange={(event) => set("work_type", event.target.value)}>
          <option value="independent">Independent</option><option value="team">Team</option><option value="client">Client</option></Select>
        <div className="grid gap-4 sm:grid-cols-2">
          <DateWithPrecision label="Start" value={project.start} onChange={(value) => set("start", value)} error={errors.start_year?.[0]} />
          <DateWithPrecision label="End" value={project.end} onChange={(value) => set("end", value)} error={errors.end_year?.[0]} />
        </div>
        <Toggle label="Ongoing" hint="No end date: the case study is still in progress." checked={project.is_ongoing} onChange={(value) => set("is_ongoing", value)} />
        <TextField label="Live URL" type="url" value={liveUrl} error={errors.links?.[0]} onChange={(event) => set("links", withLinkValue(project, "demo", event.target.value).links)} />
        <TextField label="Repository URL" type="url" value={repoUrl} onChange={(event) => set("links", withLinkValue(project, "repository", event.target.value).links)} />

        <SkillChips legend="Technologies" skills={skills} value={project.technologies} onChange={(ids) => set("technologies", ids)}
          profile={profileId ?? undefined} groups={groups}
          onCreated={(skill, group) => { if (group) setGroups((current) => current.some((item) => item.id === group.id) ? current : [...current, group]);
            setSkills((current) => current.some((item) => item.id === skill.id) ? current : [...current, skill]); }} />

        <section aria-labelledby="sections-heading" className="grid gap-4">
          <h2 id="sections-heading" className="text-xl font-semibold">Case study sections</h2>
          <p className="ds-muted text-sm">Every section is optional. Sections with text that are switched on are shown, in this order.</p>
          {sectionsOnForm.map((section, index) => <div key={`${section.kind}-${index}`} className="ds-card grid gap-3">
            <TextField label={`Section title ${index + 1}`} maxLength={160} value={section.title} onChange={(event) => set("sections", sectionsOnForm.map((item, at) => (at === index ? { ...item, title: event.target.value } : item)))} />
            <TextArea label={`${section.title || "Section"} text`} maxLength={8000} value={section.body} onChange={(event) => set("sections", sectionsOnForm.map((item, at) => (at === index ? { ...item, body: event.target.value } : item)))} />
            <Toggle label={`Show ${section.title || `section ${index + 1}`} on the page`} hint={section.status === "published" ? undefined : "Off: kept as a draft, not shown on the public page."}
              checked={section.status === "published"} onChange={(value) => set("sections", sectionsOnForm.map((item, at) => (at === index ? { ...item, status: value ? "published" : "draft" } : item)))} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="ds-button ds-button-secondary" disabled={index === 0} onClick={() => set("sections", moveItem(sectionsOnForm, index, -1))}>Move up<span className="sr-only"> {section.title}</span></button>
              <button type="button" className="ds-button ds-button-secondary" disabled={index === sectionsOnForm.length - 1} onClick={() => set("sections", moveItem(sectionsOnForm, index, 1))}>Move down<span className="sr-only"> {section.title}</span></button>
              <button type="button" className="ds-button ds-button-secondary" onClick={() => set("sections", sectionsOnForm.filter((_, at) => at !== index))}>Remove<span className="sr-only"> {section.title}</span></button>
            </div>
          </div>)}
          <div className="flex flex-wrap items-end gap-2">
            <Select label="Add a section" value={String(preset)} onChange={(event) => setPreset(Number(event.target.value))}>
              {SECTION_PRESETS.map((item, index) => <option key={item.title} value={index}>{item.label}</option>)}</Select>
            <button type="button" className="ds-button ds-button-secondary" onClick={() => { const item = SECTION_PRESETS[preset]; const section: Section = { kind: item.kind, slug: item.title.toLowerCase().replace(/[^a-z0-9]+/g, "-"), title: item.title, body: "", position: sectionsOnForm.length, status: "published" }; set("sections", [...sectionsOnForm, section]); }}>Add section</button>
          </div>
        </section>

        <section aria-labelledby="metrics-heading" className="grid gap-4">
          <h2 id="metrics-heading" className="text-xl font-semibold">Metrics</h2>
          {project.metrics.map((metric, index) => <div key={index} className="ds-card grid gap-3">
            <TextField label={`Metric ${index + 1} claim`} maxLength={160} value={metric.label} onChange={(event) => set("metrics", project.metrics.map((item, at) => (at === index ? { ...item, label: event.target.value } : item)))} />
            <TextField label={`Metric ${index + 1} value`} maxLength={160} value={metric.value} onChange={(event) => set("metrics", project.metrics.map((item, at) => (at === index ? { ...item, value: event.target.value } : item)))} />
            <TextArea label={`Metric ${index + 1} evidence note`} hint="Where the figure comes from." maxLength={2000} value={metric.evidence_note} onChange={(event) => set("metrics", project.metrics.map((item, at) => (at === index ? { ...item, evidence_note: event.target.value } : item)))} />
            <Toggle label="Approved claim" hint="Only approved claims with evidence appear publicly." checked={metric.claim_approved} onChange={(value) => set("metrics", project.metrics.map((item, at) => (at === index ? { ...item, claim_approved: value } : item)))} />
            <div><button type="button" className="ds-link text-sm text-danger" onClick={() => set("metrics", project.metrics.filter((_, at) => at !== index))}>Remove metric {index + 1}</button></div>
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
            <div><button type="button" className="ds-link text-sm text-danger" onClick={() => set("links", project.links.filter((_, at) => at !== index))}>Remove link {index + 1}</button></div>
          </div>)}
          <div><button type="button" className="ds-button ds-button-secondary" onClick={() => set("links", [...project.links, { label: "", url: "", kind: "other", is_public: false, position: project.links.length } as LinkItem])}>Add link</button></div>
        </section>

        <section aria-labelledby="images-heading" className="grid gap-4">
          <h2 id="images-heading" className="text-xl font-semibold">Images</h2>
          {project.images.map((image: Image, index) => <div key={index} className="ds-card grid gap-3">
            <ImageField id={`work-image-${index}`} label={`Image ${index + 1}`} value={image.asset ? media.get(image.asset) ?? null : null}
              onChange={(asset) => { if (asset) setMedia((current) => new Map(current).set(asset.id, asset)); set("images", project.images.map((item, at) => (at === index ? { ...item, asset: asset?.id ?? null } : item))); }} />
            <TextField label={`Image ${index + 1} caption`} maxLength={500} value={image.caption} onChange={(event) => set("images", project.images.map((item, at) => (at === index ? { ...item, caption: event.target.value } : item)))} />
            <Select label={`Image ${index + 1} role`} value={image.role} onChange={(event) => set("images", project.images.map((item, at) => (at === index ? { ...item, role: event.target.value } : item)))}>
              <option value="gallery">Gallery</option><option value="cover">Cover</option><option value="architecture">Architecture</option></Select>
            <div><button type="button" className="ds-link text-sm text-danger" onClick={() => set("images", project.images.filter((_, at) => at !== index))}>Remove image {index + 1}</button></div>
          </div>)}
          <div><button type="button" className="ds-button ds-button-secondary" onClick={() => set("images", [...project.images, { asset: null, role: "gallery", caption: "", position: project.images.length, is_confidential: false } as Image])}>Add image</button></div>
        </section>

        <MoreOptions>
          <SlugField title={project.title} value={project.slug} manual={manualSlug} error={errors.slug?.[0]} onChange={(value, manual) => { set("slug", value); setManualSlug(manual); }} />
          <Select label="Kind of work" value={project.classification} onChange={(event) => set("classification", event.target.value)}>
            {CLASSIFICATIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select>
          <Toggle label="Confidential" hint="Confidential case studies are not shown publicly, and their images are hidden." checked={project.is_confidential} onChange={(value) => set("is_confidential", value)} />
          <TextArea label="Private note" hint="Never shown publicly." value={project.private_note} onChange={(event) => set("private_note", event.target.value)} />
        </MoreOptions>

        {id && <div><BusyButton className="ds-button studio-danger-button" busy={busy} busyText="Deleting…" disabled={busy} onClick={() => void remove()}>Delete case study</BusyButton></div>}
      </form>
    </EditorShell>
    <ConflictDialog open={conflict} unsaved={project} onReload={() => void load()} onClose={() => setConflict(false)} />
  </>;
}
