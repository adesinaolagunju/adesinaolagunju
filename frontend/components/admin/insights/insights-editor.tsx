"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ConflictDialog } from "@/components/admin/ui/conflict-dialog";
import { EditorShell, type EditorActions } from "@/components/admin/ui/editor-shell";
import { BusyButton, ImageField, MoreOptions, Select, SlugField, TextArea, TextField, Toggle, useBusyAction } from "@/components/admin/ui/index";
import { RichTextEditor, type AutosaveState } from "@/components/admin/rich-text-editor";
import { goWithToast, useStudioToast } from "@/components/admin/studio-shell";
import { safeImageUrl, type MediaAsset } from "@/components/admin/media-library";
import { ChecksList, PanelCard, SearchPreview, SocialPreview } from "@/components/admin/ui/side-panel";
import { articleChecks, documentTextLength } from "@/lib/editor-checks";
import { useUnsavedGuard } from "@/components/admin/ui/editor-shell";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import { StudioError, describeFieldErrors, studioRequest } from "@/lib/studio-client";
import { toLocalDateTime, toUtcDateTime } from "@/lib/dates";
import { emptyDocument, parseDocument, sanitizeDocument, type AdminArticle, type AdminArticleRevision, type AdminTaxonomy, type TiptapDocument } from "@/lib/writing";

type Status = "draft" | "published" | "archived";
type Reference = { label: string; url: string };
type Form = {
  title: string; excerpt: string; slug: string; category: number | null; tags: number[];
  cover_asset_id: number | null; body: string; meta_title: string; meta_description: string;
  canonical_url: string; noindex: boolean; featured: boolean; private_note: string;
  publish_local: string; references: Reference[];
};

function emptyForm(): Form {
  return { title: "", excerpt: "", slug: "", category: null, tags: [], cover_asset_id: null, body: JSON.stringify(emptyDocument()),
    meta_title: "", meta_description: "", canonical_url: "", noindex: false, featured: false, private_note: "", publish_local: "", references: [] };
}

function formFrom(item: AdminArticle): Form {
  const references = ((item as unknown as { references?: { label: string; url: string }[] }).references ?? []).map((ref) => ({ label: ref.label, url: ref.url }));
  return { title: item.title, excerpt: item.excerpt, slug: item.slug, category: item.category, tags: item.tags,
    cover_asset_id: item.attached_cover_asset_id, body: JSON.stringify(item.body ?? emptyDocument()), meta_title: item.meta_title,
    meta_description: item.meta_description, canonical_url: item.canonical_url, noindex: item.noindex, featured: item.featured,
    private_note: item.private_note, publish_local: toLocalDateTime(item.publish_at), references };
}

/** Field errors from the envelope, keyed by the form field names. */
type Errors = Record<string, string[]>;

export function InsightsEditor({ id }: { id?: number }) {
  return <ConfirmProvider><InsightsEditorBody id={id} /></ConfirmProvider>;
}

function InsightsEditorBody({ id }: { id?: number }) {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const router = useRouter();
  const [form, setForm] = useState<Form>(emptyForm());
  const [initial, setInitial] = useState("");
  const [article, setArticleState] = useState<AdminArticle | null>(null);
  /** The latest saved article, read when a queued save starts (state in a closure can be one save behind). */
  const latest = useRef<AdminArticle | null>(null);
  const setArticle = useCallback((next: AdminArticle | null) => { latest.current = next; setArticleState(next); }, []);
  /** Saves run one after another, so autosave and Update never send the same revision at once. */
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [profileId, setProfileId] = useState<number | null>(null);
  const [topics, setTopics] = useState<AdminTaxonomy[]>([]);
  const [tagOptions, setTagOptions] = useState<AdminTaxonomy[]>([]);
  const [revisions, setRevisions] = useState<AdminArticleRevision[]>([]);
  const [manualSlug, setManualSlug] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [autosave, setAutosave] = useState<AutosaveState>("saved");
  const [conflict, setConflict] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [newTag, setNewTag] = useState("");
  const [cover, setCover] = useState<MediaAsset | null>(null);
  const [topicOpen, setTopicOpen] = useState(false);
  const jobs = useBusyAction();
  const [topicName, setTopicName] = useState("");
  const [topicError, setTopicError] = useState("");
  // Phase R9: goes up after every save (autosave too), so the preview beside the form reloads.
  const [savedCount, setSavedCount] = useState(0);
  const dirty = loaded && JSON.stringify(form) !== initial;
  useUnsavedGuard(dirty && !conflict);

  const body = useMemo<TiptapDocument>(() => {
    try { return parseDocument(form.body); } catch { return emptyDocument(); }
  }, [form.body]);

  const load = useCallback(async () => {
    setFormError("");
    try {
      const profiles = await studioRequest<{ results: { id: number }[] }>("/api/studio/profiles");
      const [categories, tags] = await Promise.all([
        studioRequest<{ results: AdminTaxonomy[] }>("/api/studio/writing-categories"),
        studioRequest<{ results: AdminTaxonomy[] }>("/api/studio/writing-tags"),
      ]);
      const current = id ? await studioRequest<AdminArticle>(`/api/studio/writing-articles/${id}`) : null;
      const next = current ? formFrom(current) : emptyForm();
      setProfileId(profiles.results[0]?.id ?? null);
      setTopics(categories.results);
      setTagOptions(tags.results);
      setArticle(current);
      setForm(next);
      setInitial(JSON.stringify(next));
      // The cover shows its thumbnail and alt text (looked up in the media library).
      const coverId = current?.attached_cover_asset_id ?? null;
      setCover(coverId ? (await loadMediaIndex().catch(() => new Map())).get(coverId) ?? null : null);
      setManualSlug(Boolean(current) && current!.slug !== "");
      setResetKey((value) => value + 1);
      setConflict(false);
      setLoaded(true);
      if (current) {
        const history = await studioRequest<{ results: AdminArticleRevision[] }>(`/api/studio/writing/articles/${current.id}/revisions`).catch(() => ({ results: [] }));
        setRevisions(history.results);
      }
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Unable to load this article. Check your connection and retry.");
    }
  }, [id, setArticle]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: [] }));
  }

  function payloadFor(status: Status, publishLocal: string): Record<string, unknown> {
    let document: TiptapDocument;
    try { document = sanitizeDocument(parseDocument(form.body)); } catch { throw new Error("The article body could not be read. Reload and try again."); }
    return {
      title: form.title, excerpt: form.excerpt, slug: form.slug, category: form.category, tags: form.tags,
      body: document, body_schema_version: 1, cover_asset_id: form.cover_asset_id, meta_title: form.meta_title,
      meta_description: form.meta_description, canonical_url: form.canonical_url, noindex: form.noindex,
      featured: form.featured, private_note: form.private_note, status,
      publish_at: status === "draft" ? null : toUtcDateTime(publishLocal, latest.current?.publish_at ?? null),
      references: form.references.map((ref, index) => ({ label: ref.label, url: ref.url, position: index, kind: "link", note: "", is_public: true })),
      ...(latest.current ? { expected_revision: latest.current.revision } : { profile: profileId }),
    };
  }

  /** `stay` (Ctrl+S) saves like the buttons but keeps the page open; `autosave` saves quietly. */
  async function save(status: Status, publishLocal = form.publish_local, mode: "save" | "stay" | "autosave" = "save") {
    if (busy) return;
    if (mode !== "autosave") setBusy(true);
    const run = queue.current.then(() => saveNow(status, publishLocal, mode));
    queue.current = run.catch(() => {});
    return run;
  }

  async function saveNow(status: Status, publishLocal: string, mode: "save" | "stay" | "autosave") {
    const article = latest.current;
    let payload: Record<string, unknown>;
    try { payload = payloadFor(status, publishLocal); }
    catch (reason) { setFormError(reason instanceof Error ? reason.message : "Unable to save."); setBusy(false); return; }
    setBusy(mode !== "autosave");
    setAutosave("saving");
    setFormError("");
    setErrors({});
    const snapshot = JSON.stringify(form);
    try {
      // The backend publishes through its workflow endpoint, so a publish saves the draft first (creating the
      // article when needed) and then publishes the saved revision. Owners see one action.
      let result: AdminArticle;
      // Phase R9: publishing with a draft topic would hide the topic, so the topic is published first.
      let topicPublished = "";
      const topic = topics.find((item) => item.id === form.category);
      if (status === "published" && mode !== "autosave" && topic && topic.status !== "published") {
        const savedTopic = await studioRequest<AdminTaxonomy>(`/api/studio/writing-categories/${topic.id}`, "PATCH", { status: "published", expected_revision: topic.revision })
          .catch(() => { throw new Error(`The topic “${topic.name}” could not be published, so the article was not published. Publish the topic on the Topics & tags tab, then try again.`); });
        setTopics((current) => current.map((item) => (item.id === savedTopic.id ? savedTopic : item)));
        topicPublished = topic.name;
      }
      const alsoTopic = topicPublished ? ` The topic “${topicPublished}” was published too.` : "";
      if (mode === "autosave") {
        result = await studioRequest<AdminArticle>(`/api/studio/writing/articles/${article!.id}/autosave`, "POST", payload);
      } else if (status === "published") {
        const draft = { ...payload, status: "draft", publish_at: null };
        const saved = article
          ? await studioRequest<AdminArticle>(`/api/studio/writing-articles/${article.id}`, "PATCH", draft)
          : await studioRequest<AdminArticle>("/api/studio/writing-articles", "POST", { ...draft, profile: profileId });
        setArticle(saved);
        result = await studioRequest<AdminArticle>(`/api/studio/writing/articles/${saved.id}/publish`, "POST",
          { ...payload, expected_revision: saved.revision });
      } else if (article) {
        result = await studioRequest<AdminArticle>(`/api/studio/writing-articles/${article.id}`, "PATCH", payload);
      } else {
        result = await studioRequest<AdminArticle>("/api/studio/writing-articles", "POST", payload);
      }
      setArticle(result);
      if (!article) window.history.replaceState(null, "", `/admin/insights/${result.id}`);
      const next = formFrom(result);
      setInitial(JSON.stringify(next));
      if (JSON.stringify(form) === snapshot) { setForm(next); setResetKey((value) => value + 1); }
      setAutosave("saved");
      setConflict(false);
      setSavedCount((value) => value + 1);
      if (mode === "stay") toast(`Saved.${alsoTopic}`);
      if (mode === "save") {
        const message = status === "published" ? (result.publish_at && new Date(result.publish_at) > new Date() ? "Scheduled." : "Published.") : status === "draft" ? "Draft saved." : "Saved.";
        // A save by the owner (draft, publish, unpublish) returns to the list, where the message shows;
        // autosave stays on the page.
        goWithToast("/admin/insights", `${message}${alsoTopic}`);
      }
    } catch (reason) {
      if (reason instanceof StudioError && reason.status === 409) {
        setConflict(true);
        setAutosave("conflict");
      } else if (reason instanceof StudioError && reason.fields) {
        setErrors(reason.fields);
        setFormError("Please correct the highlighted fields.");
        setAutosave("dirty");
      } else {
        setAutosave("offline");
        setFormError(reason instanceof Error ? reason.message : "Unable to save. Your changes are still here; retry.");
      }
    } finally {
      setBusy(false);
    }
  }

  // Autosave an existing article a moment after the last change (the existing autosave endpoint).
  useEffect(() => {
    if (!article || !dirty || busy || conflict) return;
    const timer = window.setTimeout(() => { void save(article.status as Status, form.publish_local, "autosave"); }, 1800);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, dirty, article, busy, conflict]);

  async function addTopic() {
    if (!profileId) return;
    const name = topicName.trim();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    await jobs.run("add-topic", async () => {
      try {
        const created = await studioRequest<AdminTaxonomy>("/api/studio/writing-categories", "POST", { profile: profileId, name, slug, description: "", status: "draft", publish_at: null });
        setTopics((current) => [...current, created]);
        set("category", created.id);
        setTopicOpen(false); setTopicName(""); setTopicError("");
        toast("Topic created as a draft and selected.");
      } catch (reason) {
        setTopicError(reason instanceof StudioError && reason.fields?.name?.[0] ? reason.fields.name[0] : "Unable to create this topic. Check the name and try again.");
      }
    });
  }

  /** Add one or more tags typed as "a, b, c". Each becomes its own tag; existing names are ticked, not created again. */
  async function addTag() {
    if (!profileId) return;
    const seen = new Set<string>();
    const names = newTag.split(",").map((part) => part.split(/\s+/).filter(Boolean).join(" ")).filter((name) => {
      const key = name.toLowerCase();
      if (!name || seen.has(key)) return false;
      seen.add(key); return true;
    });
    if (!names.length) return;
    await jobs.run("add-tag", async () => {
      const ticked: number[] = [];
      const added: AdminTaxonomy[] = [];
      const failed: string[] = [];
      let problem = "";
      for (const name of names) {
        const existing = [...tagOptions, ...added].find((tag) => tag.name.toLowerCase() === name.toLowerCase());
        if (existing) { ticked.push(existing.id); continue; }
        if (name.length > 60) { failed.push(name); problem = "A tag can be at most 60 characters."; continue; }
        try {
          const created = await studioRequest<AdminTaxonomy>("/api/studio/writing-tags", "POST", { profile: profileId, name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 110) || "tag", status: "published", publish_at: null });
          added.push(created); ticked.push(created.id);
        } catch (reason) {
          failed.push(name);
          problem = reason instanceof StudioError && reason.fields ? describeFieldErrors(reason.fields) : reason instanceof Error ? reason.message : "Unable to create this tag.";
        }
      }
      if (added.length) setTagOptions((current) => [...current, ...added]);
      if (ticked.length) setForm((current) => ({ ...current, tags: [...new Set([...current.tags, ...ticked])] }));
      // Tags that could not be saved stay in the box so they can be fixed and added again.
      setNewTag(failed.join(", "));
      setFormError(failed.length ? `Not added: ${failed.join(", ")}. ${problem}` : "");
    });
  }

  async function restore(entry: AdminArticleRevision) {
    if (!article || !(await confirm({ title: `Restore revision ${entry.revision}?`, description: "Your current version stays in the history, so nothing is lost.", confirmLabel: "Restore revision" }))) return;
    await jobs.run(`restore-${entry.id}`, async () => {
      try {
        const result = await studioRequest<AdminArticle>(`/api/studio/writing/articles/${article.id}/restore`, "POST", { expected_revision: article.revision, revision_id: entry.id });
        setArticle(result);
        const next = formFrom(result);
        setForm(next); setInitial(JSON.stringify(next)); setResetKey((value) => value + 1);
        toast("Revision restored.");
      } catch (reason) {
        setFormError(reason instanceof Error ? reason.message : "Unable to restore this revision.");
      }
    });
  }

  async function remove() {
    if (!article || !(await confirm({ title: `Delete “${article.title}”?`, description: "The article and its history are removed. This cannot be undone.", confirmLabel: "Delete article", destructive: true }))) return;
    await jobs.run("delete", async () => {
      try {
        await studioRequest(`/api/studio/writing-articles/${article.id}`, "DELETE", { expected_revision: article.revision, permanent: true, confirm: true });
        router.push("/admin/insights");
      } catch (reason) {
        setFormError(reason instanceof Error ? reason.message : "Unable to delete this article.");
      }
    });
  }

  const live = article?.status === "published" && (!article.publish_at || new Date(article.publish_at) <= new Date());
  const actions: EditorActions = {
    saveDraft: () => void save("draft", "", "save"),
    publish: () => void save("published", form.publish_local, "save"),
    unpublish: async () => { if (await confirm({ title: "Unpublish this article?", description: "It will be removed from the public site and kept as a draft.", confirmLabel: "Unpublish", destructive: true })) void save("draft", "", "save"); },
    schedule: (local) => void save("published", local, "save"),
    preview: article ? () => window.open(`/admin/insights/${article.id}/preview`, "_blank", "noopener,noreferrer") : undefined,
    viewOnSite: article && article.status === "published" ? `/insights/${article.slug}` : null,
    keySave: () => void save(article ? article.status as Status : "draft", article?.status === "published" ? form.publish_local : "", "stay"),
  };
  const host = typeof window === "undefined" ? "" : window.location.host;
  const details = <>
    <PanelCard title="Checks"><ChecksList checks={articleChecks({ title: form.title, excerpt: form.excerpt, meta_description: form.meta_description,
      category: form.category, plain_text_length: documentTextLength(body),
      topic_draft: topics.find((item) => item.id === form.category && item.status !== "published")?.name }, cover)} /></PanelCard>
    <PanelCard title="Cover">
      <ImageField id="insight-cover" label="Cover image" value={cover} hint={form.cover_asset_id ? "Choose again to change it." : "Optional. Used for social and search previews."}
        error={errors.cover_asset_id?.[0]} onChange={(asset: MediaAsset | null) => { setCover(asset); set("cover_asset_id", asset?.id ?? null); }} />
    </PanelCard>
    <PanelCard title="Homepage">
      <Toggle label="Featured on the homepage" checked={form.featured} onChange={(value) => set("featured", value)} />
    </PanelCard>
    <PanelCard title="Search and sharing">
      <TextField label="SEO title" hint="Leave empty to use the title." maxLength={200} value={form.meta_title} error={errors.meta_title?.[0]} onChange={(event) => set("meta_title", event.target.value)} />
      <TextArea label="Meta description" hint={`Leave empty to use the excerpt. ${form.meta_description.length}/160.`} maxLength={300} value={form.meta_description} error={errors.meta_description?.[0]}
        onChange={(event) => set("meta_description", event.target.value)} />
      <SearchPreview title={form.meta_title || form.title} url={`${host}/insights/${form.slug || "…"}`} description={form.meta_description || form.excerpt} />
      <SocialPreview image={cover ? safeImageUrl(cover.url) : null} domain={host} title={form.meta_title || form.title} description={form.meta_description || form.excerpt} />
    </PanelCard>
  </>;
  const topicOptions = topics.filter((topic) => topic.status === "published" || topic.id === form.category);
  if (!loaded) return <p role="status" className="ds-muted">{formError || "Loading the article…"}</p>;

  return <>
    <nav aria-label="Breadcrumb" className="mb-4 text-sm"><Link className="ds-link" href="/admin/insights">← Insights</Link></nav>
    <EditorShell title={article ? form.title || "Untitled article" : "New article"} status={article ? article.status : "draft"}
      publishAt={article?.publish_at ?? null} live={live} dirty={dirty} busy={busy} actions={actions}
      panel={{ details, previewSrc: article ? `/admin/embed/insights/${article.id}` : null, previewVersion: savedCount }}>
      {formError && <p role="alert" className="ds-card text-sm">{formError}</p>}
      <form className="grid gap-6" onSubmit={(event: FormEvent<HTMLFormElement>) => event.preventDefault()} aria-label="Article">
        <TextField label="Title" required maxLength={200} value={form.title} error={errors.title?.[0]}
          onChange={(event) => { set("title", event.target.value); }} />
        <TextArea label="Excerpt" hint="Shown on the Insights list and in link previews." maxLength={400} value={form.excerpt} error={errors.excerpt?.[0]}
          onChange={(event) => set("excerpt", event.target.value)} />
        <div className="grid gap-2">
          <Select label="Topic" value={form.category ?? ""} error={errors.category?.[0]} required={false}
            onChange={(event) => set("category", event.target.value ? Number(event.target.value) : null)}>
            <option value="">No topic yet</option>
            {topicOptions.map((topic) => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
          </Select>
          {!topicOpen && <div><button type="button" className="ds-link text-sm" onClick={() => setTopicOpen(true)}>+ New topic</button></div>}
          {topicOpen && <div className="ds-card grid gap-3">
            <TextField label="New topic name" required maxLength={160} value={topicName} error={topicError || undefined} onChange={(event) => setTopicName(event.target.value)} />
            <p className="ds-muted text-xs">New topics start as drafts. Publishing this article publishes its topic too.</p>
            <div className="flex flex-wrap gap-2">
              <BusyButton className="ds-button ds-button-primary" disabled={!topicName.trim() || jobs.busy} busy={jobs.pending === "add-topic"} busyText="Adding topic…" onClick={() => void addTopic()}>Add topic and select it</BusyButton>
              <button type="button" className="ds-button ds-button-secondary" onClick={() => { setTopicOpen(false); setTopicError(""); }}>Cancel</button>
            </div>
          </div>}
        </div>
        <fieldset className="grid gap-2">
          <legend className="ds-label">Tags</legend>
          <div className="flex flex-wrap gap-2">{tagOptions.map((tag) => <label key={tag.id} className="ds-check flex items-center gap-2 rounded-full border px-3 py-1">
            <input type="checkbox" checked={form.tags.includes(tag.id)} onChange={(event) => set("tags", event.target.checked ? [...form.tags, tag.id] : form.tags.filter((value) => value !== tag.id))} />
            {tag.name}</label>)}</div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-60 flex-1"><TextField label="New tags" hint="Separate several with commas, e.g. Django, APIs, Testing." value={newTag} maxLength={2000}
              onChange={(event) => setNewTag(event.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void addTag(); } }} /></div>
            <BusyButton className="ds-button ds-button-secondary" onClick={() => void addTag()} disabled={!newTag.replace(/[,\s]/g, "") || jobs.busy} busy={jobs.pending === "add-tag"} busyText="Adding tags…">Add tags</BusyButton>
          </div>
        </fieldset>
        <div className="grid gap-2">
          <span className="ds-label">Body</span>
          <RichTextEditor value={body} resetKey={resetKey} autosave={autosave} onChange={(document) => { setForm((current) => ({ ...current, body: JSON.stringify(document) })); }}
            onError={(message) => setFormError(message)} />
          {errors.body?.[0] && <p role="alert" className="text-sm text-danger">{errors.body[0]}</p>}
        </div>
        <TextField label="Publish at (local time)" type="datetime-local" hint="Leave empty to publish now. Set a future time and use Schedule… to go live later." value={form.publish_local} onChange={(event) => set("publish_local", event.target.value)} error={errors.publish_at?.[0]} />

        <MoreOptions>
          <SlugField title={form.title} value={form.slug} manual={manualSlug} error={errors.slug?.[0]}
            onChange={(value, manual) => { set("slug", value); setManualSlug(manual); }} />
          <TextField label="Canonical URL" type="url" hint="Only if this article first appeared elsewhere." value={form.canonical_url} error={errors.canonical_url?.[0]} onChange={(event) => set("canonical_url", event.target.value)} />
          <Toggle label="Hide from search engines (noindex)" checked={form.noindex} onChange={(value) => set("noindex", value)} />
          <TextArea label="Private note" hint="Never shown publicly." value={form.private_note} onChange={(event) => set("private_note", event.target.value)} />
          <fieldset className="grid gap-2">
            <legend className="ds-label">References</legend>
            {form.references.map((ref, index) => <div key={index} className="flex flex-wrap items-end gap-2">
              <TextField label={`Reference ${index + 1} label`} value={ref.label} onChange={(event) => set("references", form.references.map((item, at) => at === index ? { ...item, label: event.target.value } : item))} />
              <TextField label={`Reference ${index + 1} link`} type="url" value={ref.url} onChange={(event) => set("references", form.references.map((item, at) => at === index ? { ...item, url: event.target.value } : item))} />
              <button type="button" className="ds-button ds-button-secondary" onClick={() => set("references", form.references.filter((_, at) => at !== index))}>Remove<span className="sr-only"> reference {index + 1}</span></button>
            </div>)}
            <div><button type="button" className="ds-button ds-button-secondary" onClick={() => set("references", [...form.references, { label: "", url: "" }])}>Add reference</button></div>
          </fieldset>
        </MoreOptions>

        {article && <section aria-labelledby="history-heading" className="grid gap-3">
          <h2 id="history-heading" className="text-lg font-semibold">History</h2>
          {revisions.length === 0 ? <p className="ds-muted text-sm">No earlier versions yet.</p> : <ol className="grid gap-2 text-sm">
            {revisions.map((entry) => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>Version {entry.revision} · {entry.created_at.slice(0, 16).replace("T", " ")} · {entry.event}</span>
              <BusyButton className="ds-link" busy={jobs.pending === `restore-${entry.id}`} busyText="Restoring…" disabled={jobs.busy} onClick={() => void restore(entry)}>Restore<span className="sr-only"> version {entry.revision}</span></BusyButton>
            </li>)}
          </ol>}
        </section>}

        {article && <div><BusyButton className="ds-button studio-danger-button" busy={jobs.pending === "delete"} busyText="Deleting…" disabled={jobs.busy} onClick={() => void remove()}>Delete article</BusyButton></div>}
      </form>
    </EditorShell>
    <ConflictDialog open={conflict} unsaved={form} onReload={() => void load()} onClose={() => setConflict(false)} />
  </>;
}
