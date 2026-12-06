"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Breadcrumbs, Card } from "@/components/design-system/primitives";
import { useUnsavedChanges } from "@/components/admin/crud";
import { MediaLibrary } from "@/components/admin/media-library";
import { PermanentDeleteButton } from "@/components/admin/permanent-delete";
import { RichTextEditor, type AutosaveState } from "@/components/admin/rich-text-editor";
import { StatusChip } from "@/components/admin/status-chip";
import { useStudioToast } from "@/components/admin/studio-shell";
import { StudioError, studioRequest } from "@/lib/studio-client";
import { nowLocalDateTime, toLocalDateTime, toUtcDateTime } from "@/lib/dates";
import { documentPlainText, emptyDocument, isSafeHttpUrl, parseDocument, sanitizeDocument,
         type AdminArticle, type AdminArticleRevision, type AdminReference, type AdminTaxonomy,
         type ArticlePreview, type TiptapDocument } from "@/lib/writing";

type ProfileOption = { id: number; display_name: string; slug: string };
type ProfilePage = { results: ProfileOption[] };
type TaxonomyResponse = { results: AdminTaxonomy[] };
type SaveAction = "save" | "draft" | "publish" | "autosave";

type Form = {
  profile: number | null;
  title: string;
  subtitle: string;
  excerpt: string;
  slug: string;
  category: number | null;
  tags: number[];
  author: number | null;
  cover_asset_id: number | null;
  body: string;
  meta_title: string;
  meta_description: string;
  canonical_url: string;
  noindex: boolean;
  featured: boolean;
  featured_order: number;
  private_note: string;
  status: "draft" | "published" | "archived";
  approved: boolean;
  publish_local: string;
  references: AdminReference[];
};

function emptyForm(profile: number | null): Form {
  return {
    profile, title: "", subtitle: "", excerpt: "", slug: "", category: null, tags: [], author: null,
    cover_asset_id: null, body: JSON.stringify(emptyDocument(), null, 2), meta_title: "", meta_description: "",
    canonical_url: "", noindex: false, featured: false, featured_order: 0, private_note: "", status: "draft",
    approved: false, publish_local: "", references: [],
  };
}

function asForm(item: AdminArticle): Form {
  return {
    profile: item.profile, title: item.title, subtitle: item.subtitle, excerpt: item.excerpt, slug: item.slug,
    category: item.category, tags: item.tags, author: item.author,
    cover_asset_id: item.attached_cover_asset_id, body: JSON.stringify(item.body ?? emptyDocument(), null, 2),
    meta_title: item.meta_title, meta_description: item.meta_description, canonical_url: item.canonical_url,
    noindex: item.noindex, featured: item.featured, featured_order: item.featured_order,
    private_note: item.private_note, status: item.status, approved: item.approved,
    publish_local: toLocalDateTime(item.publish_at), references: item.references,
  };
}

function documentFrom(value: string): TiptapDocument {
  return parseDocument(value);
}

const ACTION_MESSAGES: Record<SaveAction, string> = {
  save: "Article saved.",
  draft: "Draft saved.",
  publish: "Article published.",
  autosave: "Autosaved.",
};

export function WritingEditor({ id }: { id?: number }) {
  const [form, setForm] = useState<Form>(emptyForm(null));
  const [initial, setInitial] = useState("");
  const [selected, setSelected] = useState<AdminArticle | null>(null);
  const [profiles, setProfiles] = useState<ProfileOption[]>([]);
  const [categories, setCategories] = useState<AdminTaxonomy[]>([]);
  const [tags, setTags] = useState<AdminTaxonomy[]>([]);
  const [taxonomyName, setTaxonomyName] = useState("");
  const [taxonomySlug, setTaxonomySlug] = useState("");
  const [taxonomyKind, setTaxonomyKind] = useState<"category" | "tag">("category");
  const [preview, setPreview] = useState<ArticlePreview | null>(null);
  const [previewMode, setPreviewMode] = useState<"saved" | "unsaved">("saved");
  const [revisions, setRevisions] = useState<AdminArticleRevision[]>([]);
  const [restoring, setRestoring] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saveStatus, setSaveStatus] = useState<AutosaveState>("saved");
  const [conflict, setConflict] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const formRef = useRef(form);
  const lastAction = useRef<SaveAction>("save");
  const persistRef = useRef<(action: SaveAction, options?: { expectedRevision?: number; article?: AdminArticle }) => Promise<void>>(async () => {});
  const toast = useStudioToast();
  const router = useRouter();
  const dirty = !!initial && JSON.stringify(form) !== initial;
  useUnsavedChanges(dirty && !conflict);

  useEffect(() => { formRef.current = form; }, [form]);

  const loadTaxonomies = useCallback(async () => Promise.all([
    studioRequest<TaxonomyResponse>("/api/studio/writing-categories"),
    studioRequest<TaxonomyResponse>("/api/studio/writing-tags"),
  ]), []);

  const loadRevisions = useCallback(async (articleId: number) => {
    try {
      const data = await studioRequest<{ results: AdminArticleRevision[] }>(
        `/api/studio/writing/articles/${articleId}/revisions`);
      setRevisions(data.results);
    } catch {
      setRevisions([]);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setConflict(false);
    try {
      const profileData = await studioRequest<ProfilePage>("/api/studio/profiles?page=1&status=published");
      const [categoryData, tagData] = await loadTaxonomies();
      const article = id ? await studioRequest<AdminArticle>(`/api/studio/writing-articles/${id}`) : null;
      setProfiles(profileData.results.filter((item) => item.id > 0));
      setCategories(categoryData.results);
      setTags(tagData.results);
      const next = article ? asForm(article) : emptyForm(profileData.results[0]?.id ?? null);
      setSelected(article);
      setForm(next);
      setInitial(JSON.stringify(next));
      setPreview(null);
      setSaveStatus("saved");
      setEditorKey((value) => value + 1);
      setRevisions([]);
      if (article) await loadRevisions(article.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load article details. Check your connection and retry.");
      setSaveStatus("offline");
    } finally {
      setLoading(false);
    }
  }, [id, loadRevisions, loadTaxonomies]);

  useEffect(() => { void Promise.resolve().then(() => load()); }, [load]);

  function set<K extends keyof Form>(key: K, value: Form[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  const editorValue = useMemo(() => {
    try { return documentFrom(form.body); } catch { return emptyDocument(); }
  }, [form.body]);

  const handleBodyChange = useCallback((document: TiptapDocument) => {
    setForm((current) => ({ ...current, body: JSON.stringify(document) }));
    setSaveStatus("dirty");
  }, []);

  function bodyDocument(): TiptapDocument {
    let document: TiptapDocument;
    try { document = documentFrom(form.body); }
    catch { throw new Error("Body must be valid JSON with a Tiptap doc."); }
    return sanitizeDocument(document);
  }

  function referencePayload() {
    return form.references.map((reference, index) => ({
      ...(reference.id ? { id: reference.id } : {}), label: reference.label, url: reference.url,
      kind: reference.kind, note: reference.note, is_public: reference.is_public, position: index,
    }));
  }

  function buildPayload(article: AdminArticle | null, expectedRevision?: number): Record<string, unknown> {
    const payload: Record<string, unknown> = {
      title: form.title, subtitle: form.subtitle, excerpt: form.excerpt, slug: form.slug,
      category: form.category, tags: form.tags, body: bodyDocument(), body_schema_version: 1,
      cover_asset_id: form.cover_asset_id, meta_title: form.meta_title, meta_description: form.meta_description,
      canonical_url: form.canonical_url, noindex: form.noindex, featured: form.featured,
      featured_order: Number(form.featured_order), private_note: form.private_note,
      status: form.status, approved: form.approved,
      publish_at: toUtcDateTime(form.publish_local, article?.publish_at ?? null),
      references: referencePayload(),
    };
    if (form.author) payload.author = form.author;
    if (article) payload.expected_revision = expectedRevision ?? article.revision;
    else payload.profile = form.profile;
    return payload;
  }

  function acceptResult(result: AdminArticle, snapshot: string, created: boolean) {
    setSelected(result);
    const next = asForm(result);
    if (JSON.stringify(formRef.current) === snapshot) {
      setForm(next);
      setInitial(JSON.stringify(next));
      setEditorKey((value) => value + 1);
      setSaveStatus("saved");
      setConflict(false);
    } else {
      setInitial(JSON.stringify(next));
      setSaveStatus("dirty");
    }
    setPreview(null);
    if (created) window.history.replaceState(null, "", `/admin/writing/${result.id}`);
  }

  function handleFailure(reason: unknown, action: SaveAction) {
    if (reason instanceof StudioError && reason.status === 409) {
      setConflict(true);
      setSaveStatus("conflict");
      setError("This article changed in another session. Review the latest version or explicitly overwrite it.");
      return;
    }
    if ((reason instanceof StudioError && reason.status === 503) || reason instanceof TypeError) {
      setSaveStatus("offline");
      setError("Studio is unreachable. Your changes are still in this browser; retry when the connection returns.");
      return;
    }
    setSaveStatus("dirty");
    setError(reason instanceof Error ? reason.message : `Unable to ${action} this article.`);
  }

  async function persist(action: SaveAction, options: { expectedRevision?: number; article?: AdminArticle } = {}) {
    if (saving) return;
    const article = options.article ?? selected;
    if (action !== "save" && !article) return;
    setSaving(true);
    setError("");
    setMessage("");
    setSaveStatus("saving");
    lastAction.current = action;
    const snapshot = JSON.stringify(form);
    try {
      const payload = buildPayload(article, options.expectedRevision);
      if (action === "draft") {
        Object.assign(payload, { status: "draft", approved: false, publish_at: null });
      } else if (action === "publish") {
        Object.assign(payload, { status: "published", approved: true });
      }
      const created = action === "save" && !article;
      const endpoint = action === "save"
        ? article ? `/api/studio/writing-articles/${article.id}` : "/api/studio/writing-articles"
        : `/api/studio/writing/articles/${article!.id}/${action}`;
      const result = await studioRequest<AdminArticle>(endpoint, action === "save" && article ? "PATCH" : "POST", payload);
      acceptResult(result, snapshot, created);
      await loadRevisions(result.id);
      setMessage(action === "publish" && result.publish_at && new Date(result.publish_at) > new Date()
        ? `Scheduled for ${toLocalDateTime(result.publish_at)}. It stays private until then.`
        : ACTION_MESSAGES[action]);
      toast(ACTION_MESSAGES[action]);
    } catch (reason) {
      handleFailure(reason, action);
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => { persistRef.current = persist; });
  useEffect(() => {
    if (!selected || !dirty || saving || conflict || loading || saveStatus === "offline") return;
    const timer = window.setTimeout(() => { void persistRef.current("autosave"); }, 1800);
    return () => window.clearTimeout(timer);
  }, [form, dirty, selected, saving, conflict, loading, saveStatus]);

  async function resolveConflict(choice: "server" | "mine") {
    if (choice === "server") {
      await load();
      return;
    }
    if (!selected) return;
    try {
      const latest = await studioRequest<AdminArticle>(`/api/studio/writing-articles/${selected.id}`);
      await persist(lastAction.current === "autosave" ? "save" : lastAction.current,
        { article: latest, expectedRevision: latest.revision });
    } catch (reason) {
      handleFailure(reason, lastAction.current);
    }
  }

  async function archive() {
    if (!selected || !window.confirm(`Archive “${selected.title}”? It will no longer be public.`)) return;
    try {
      await studioRequest(`/api/studio/writing-articles/${selected.id}`, "DELETE", {
        expected_revision: selected.revision,
      });
      toast("Article archived.");
      router.push("/admin/writing");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to archive this article.");
    }
  }

  async function removePermanently() {
    if (!selected) return;
    try {
      await studioRequest(`/api/studio/writing-articles/${selected.id}`, "DELETE", {
        expected_revision: selected.revision, permanent: true, confirm: true,
      });
      toast("Article permanently deleted.");
      router.push("/admin/writing");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete this article permanently.");
      throw reason;
    }
  }

  async function previewArticle(mode: "saved" | "unsaved") {
    if (!selected) return;
    setPreviewMode(mode);
    try {
      const previewPayload = {
        title: form.title, subtitle: form.subtitle, excerpt: form.excerpt, body: bodyDocument(),
        body_schema_version: 1, references: referencePayload(), status: form.status, approved: form.approved,
        publish_at: toUtcDateTime(form.publish_local, selected.publish_at ?? null),
      };
      setPreview(mode === "unsaved"
        ? await studioRequest<ArticlePreview>(`/api/studio/writing/articles/${selected.id}/preview`, "POST", previewPayload)
        : await studioRequest<ArticlePreview>(`/api/studio/writing/articles/${selected.id}/preview`));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load the preview.");
    }
  }

  async function restore(entry: AdminArticleRevision) {
    if (!selected) return;
    setRestoring(entry.id);
    setError("");
    try {
      const result = await studioRequest<AdminArticle>(`/api/studio/writing/articles/${selected.id}/restore`, "POST", {
        expected_revision: selected.revision, revision_id: entry.id,
      });
      acceptResult(result, JSON.stringify(form), false);
      await loadRevisions(result.id);
      setMessage(`Restored revision ${entry.revision}. Publication status was preserved.`);
      toast("Revision restored.");
    } catch (reason) {
      handleFailure(reason, "save");
    } finally {
      setRestoring(null);
    }
  }

  async function addTaxonomy() {
    if (!form.profile || !taxonomyName.trim() || !taxonomySlug.trim()) return;
    try {
      const created = await studioRequest<AdminTaxonomy>(`/api/studio/writing-${taxonomyKind}s`, "POST", {
        profile: form.profile, name: taxonomyName, slug: taxonomySlug, position: 0, status: "draft",
      });
      const [categoryData, tagData] = await loadTaxonomies();
      setCategories(categoryData.results);
      setTags(tagData.results);
      if (taxonomyKind === "category") set("category", created.id);
      else set("tags", [...form.tags, created.id]);
      setTaxonomyName("");
      setTaxonomySlug("");
      setError("");
      toast(`${taxonomyKind === "category" ? "Category" : "Tag"} created.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to create taxonomy.");
    }
  }

  async function removeTaxonomyPermanently(kind: "category" | "tag", item: AdminTaxonomy) {
    try {
      await studioRequest(`/api/studio/writing-${kind === "category" ? "categories" : "tags"}/${item.id}`, "DELETE", {
        expected_revision: item.revision, permanent: true, confirm: true,
      });
      const [categoryData, tagData] = await loadTaxonomies();
      setCategories(categoryData.results);
      setTags(tagData.results);
      if (kind === "category" && form.category === item.id) set("category", null);
      if (kind === "tag") set("tags", form.tags.filter((value) => value !== item.id));
      toast(`${kind === "category" ? "Category" : "Tag"} permanently deleted.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete taxonomy permanently.");
      throw reason;
    }
  }

  function addReference() {
    set("references", [...form.references, {
      label: "", url: "", kind: "other", note: "", is_public: false, position: form.references.length,
    }]);
  }

  function updateReference(index: number, key: keyof AdminReference, value: string | boolean) {
    set("references", form.references.map((reference, position) => position === index
      ? { ...reference, [key]: value } : reference));
  }

  const bodyText = useMemo(() => {
    try { return documentPlainText(documentFrom(form.body)); } catch { return ""; }
  }, [form.body]);
  const checklist = [
    { label: "Title", done: !!form.title.trim(), required: true },
    { label: "Slug", done: /^[a-zA-Z0-9_-]+$/.test(form.slug), required: true },
    { label: "Excerpt", done: !!form.excerpt.trim(), required: true },
    { label: "Category", done: !!form.category, required: true },
    { label: "Body text", done: bodyText.trim().length > 0, required: true },
    { label: "Approved for publication", done: form.approved, required: true },
    { label: "Publish time set", done: !!form.publish_local, required: false },
    { label: "Public cover selected", done: !!form.cover_asset_id, required: false },
  ];
  const readyToPublish = checklist.filter((item) => item.required).every((item) => item.done);

  if (loading) return <div className="py-20">
    <h1 className="sr-only">Article editor</h1>
    <p role="status">Loading article…</p>
  </div>;
  return <div className="space-y-7">
    <Breadcrumbs items={[{ label: "Studio", href: "/admin/dashboard" }, { label: "Writing", href: "/admin/writing" },
      { label: selected ? selected.title : "New article" }]} />
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold">{selected ? "Edit article" : "New draft article"}</h1>
        <p className="ds-muted mt-2">Rich text is stored as canonical Tiptap JSON; safe HTML is derived on the server.</p></div>
      <div className="flex flex-wrap gap-3">{selected && <>
        <StatusChip status={selected.status} />
        <button type="button" className="ds-button ds-button-secondary" data-testid="preview-saved"
          onClick={() => void previewArticle("saved")}>Saved preview</button>
        <button type="button" className="ds-button ds-button-secondary" data-testid="preview-unsaved"
          onClick={() => void previewArticle("unsaved")}>Preview unsaved</button>
        <button type="button" className="ds-button ds-button-secondary" onClick={() => void archive()}>Archive</button>
        <PermanentDeleteButton itemName={selected.title} onDelete={removePermanently} label="Delete permanently" />
      </>}<Link className="ds-button ds-button-secondary" href="/admin/writing" data-studio-navigation>Back to list</Link></div>
    </header>

    {conflict && <div role="alert" className="ds-card studio-writing-conflict" data-testid="conflict-banner">
      <p className="font-semibold">Version conflict</p>
      <p className="ds-muted mt-1">Another edit changed this article. Choose which version should win.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" className="ds-button ds-button-secondary" data-testid="conflict-use-server"
          onClick={() => void resolveConflict("server")}>Use the latest saved version</button>
        <button type="button" className="ds-button ds-button-primary" data-testid="conflict-overwrite"
          disabled={saving} onClick={() => void resolveConflict("mine")}>Overwrite with my version</button>
      </div>
    </div>}
    {error && <div role="alert" className="ds-card"><p>{error}</p><div className="mt-2 flex flex-wrap gap-3">
      <button type="button" className="ds-link" onClick={() => void load()}>Retry loading</button>
      {selected && <button type="button" className="ds-link" data-testid="retry-action"
        onClick={() => void persist(lastAction.current)}>Retry last action</button>}
    </div></div>}
    {message && <p role="status" className="ds-card" data-testid="save-message">{message}</p>}

    <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void persist("save"); }}
      className="studio-writing-layout">
      <div className="grid gap-5">
        <Card>
          <h2 className="text-xl font-semibold">Editorial content</h2>
          <div className="mt-5 grid gap-4">
            <label className="ds-label">Title<input className="ds-input" required maxLength={200} value={form.title} onChange={(event) => set("title", event.target.value)} /></label>
            <label className="ds-label">Subtitle<input className="ds-input" maxLength={250} value={form.subtitle} onChange={(event) => set("subtitle", event.target.value)} /></label>
            <label className="ds-label">Excerpt<textarea className="ds-input" rows={3} maxLength={2000} value={form.excerpt} onChange={(event) => set("excerpt", event.target.value)} /></label>
            <label className="ds-label">Slug<input className="ds-input" required maxLength={120} pattern="[a-zA-Z0-9_-]+" value={form.slug} onChange={(event) => set("slug", event.target.value)} /></label>
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-semibold">Article body</h3>
                <p className="ds-muted text-sm">Allowlisted nodes and marks only. Raw HTML and arbitrary embeds are never stored.</p>
              </div>
              <RichTextEditor value={editorValue} resetKey={editorKey} autosave={saveStatus}
                onChange={handleBodyChange} onError={setError} />
            </div>
            <div><div className="flex items-center justify-between gap-3"><h3 className="font-semibold">References</h3><button type="button" className="ds-button ds-button-secondary" onClick={addReference}>Add reference</button></div>
              {form.references.length === 0 && <p className="ds-muted mt-2 text-sm">No references yet.</p>}
              <div className="mt-3 grid gap-4">{form.references.map((reference, index) => <div key={index} className="studio-writing-reference">
                <label className="ds-label">Label<input className="ds-input" maxLength={120} value={reference.label} onChange={(event) => updateReference(index, "label", event.target.value)} /></label>
                <label className="ds-label">URL<input className="ds-input" type="url" maxLength={500} value={reference.url} onChange={(event) => updateReference(index, "url", event.target.value)} /></label>
                <label className="ds-label">Kind<select className="ds-input" value={reference.kind} onChange={(event) => updateReference(index, "kind", event.target.value)}><option value="source">Source</option><option value="further_reading">Further reading</option><option value="repository">Repository</option><option value="other">Other</option></select></label>
                <label className="ds-label">Note<textarea className="ds-input" rows={2} maxLength={500} value={reference.note} onChange={(event) => updateReference(index, "note", event.target.value)} /></label>
                <label className="ds-check"><input type="checkbox" checked={reference.is_public} onChange={(event) => updateReference(index, "is_public", event.target.checked)} /> Show on public article</label>
                <button type="button" className="ds-button ds-button-secondary" onClick={() => set("references", form.references.filter((_, position) => position !== index))}>Remove</button>
              </div>)}</div>
            </div>
            {selected && <div className="ds-muted text-sm">Derived: {selected.reading_time} min read · {selected.headings.length} headings · {selected.plain_text.length} plain-text characters</div>}
          </div>
        </Card>
        {preview && <Card><h2 className="text-xl font-semibold">{previewMode === "unsaved" ? "Unsaved draft preview" : "Saved draft preview"}</h2>
          <p className="ds-muted mt-1">Server-rendered from submitted JSON without storing it; private notes are excluded.</p>
          <div className="studio-writing-preview mt-4"><h3>{preview.title}</h3>{preview.subtitle && <p><em>{preview.subtitle}</em></p>}
            <div dangerouslySetInnerHTML={{ __html: preview.safe_html }} />
            {!!preview.references?.length && <ul className="studio-writing-preview-references">{preview.references.map((reference, index) => <li key={index}>
              {isSafeHttpUrl(reference.url)
                ? <a href={reference.url} target="_blank" rel="noopener noreferrer">{reference.label || reference.url}</a>
                : <span>{reference.label || "Reference"}</span>}
            </li>)}</ul>}
          </div>
        </Card>}
      </div>
      <aside className="studio-writing-sidebar" aria-label="Article metadata">
        <Card>
          <h2 className="text-xl font-semibold">Publication</h2>
          <div className="mt-4 grid gap-4">
            <label className="ds-label">Profile<select className="ds-input" value={form.profile ?? ""} onChange={(event) => set("profile", Number(event.target.value))} disabled={!!selected} required><option value="">Choose profile</option>{profiles.map((item) => <option key={item.id} value={item.id}>{item.display_name}</option>)}</select></label>
            <label className="ds-label">Status<select className="ds-input" value={form.status} onChange={(event) => set("status", event.target.value as Form["status"])}><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
            <label className="ds-check"><input type="checkbox" checked={form.approved} onChange={(event) => set("approved", event.target.checked)} /> Approved for publication</label>
            <label className="ds-label">Publish at<input className="ds-input" type="datetime-local" value={form.publish_local} onChange={(event) => set("publish_local", event.target.value)} /></label>
            <div><button type="button" className="ds-link" onClick={() => set("publish_local", nowLocalDateTime())}>Set publish time to now</button><span className="ds-muted text-sm"> — fills the publish time with the current local time. You still need to save or publish.</span></div>
            <p className="ds-muted text-sm">Future dates remain private until due; no background worker is required.</p>
            <label className="ds-check"><input type="checkbox" checked={form.featured} onChange={(event) => set("featured", event.target.checked)} /> Featured article</label>
            <label className="ds-label">Featured order<input className="ds-input" type="number" min={0} max={9999} value={form.featured_order} onChange={(event) => set("featured_order", Number(event.target.value))} /></label>
            <label className="ds-label">Private editorial note<textarea className="ds-input" rows={3} maxLength={2000} value={form.private_note} onChange={(event) => set("private_note", event.target.value)} /></label>
          </div>
          <div className="studio-writing-actions mt-4">
            <button type="submit" disabled={saving} className="ds-button ds-button-primary">{saving ? "Saving…" : selected ? "Save changes" : "Create draft"}</button>
            {selected && <button type="button" className="ds-button ds-button-secondary" data-testid="save-draft"
              disabled={saving} onClick={() => void persist("draft")}>Save as draft</button>}
            {selected && <button type="button" className="ds-button ds-button-green" data-testid="publish-article"
              disabled={saving || !readyToPublish} onClick={() => void persist("publish")}>
              {form.publish_local ? "Schedule publication" : "Publish now"}</button>}
          </div>
        </Card>
        <Card>
          <h2 className="text-xl font-semibold">Publication checklist</h2>
          <ul className="studio-writing-checklist mt-3" data-testid="publication-checklist">
            {checklist.map((item) => <li key={item.label} data-done={item.done}>
              <span aria-hidden="true">{item.done ? "✓" : "○"}</span> {item.label}{item.required ? "" : " (optional)"}
            </li>)}
          </ul>
          {!readyToPublish && <p className="ds-muted mt-2 text-sm">Complete the required items before publishing.</p>}
        </Card>
        <Card>
          <h2 className="text-xl font-semibold">Taxonomy</h2>
          <div className="mt-4 grid gap-4">
            <label className="ds-label">Category<select className="ds-input" value={form.category ?? ""} onChange={(event) => set("category", Number(event.target.value) || null)} required><option value="">Choose category</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            <fieldset className="grid gap-2"><legend className="ds-label">Tags</legend>{tags.length === 0 && <p className="ds-muted text-sm">No tags yet.</p>}{tags.map((item) => <label key={item.id} className="ds-check"><input type="checkbox" checked={form.tags.includes(item.id)} onChange={(event) => set("tags", event.target.checked ? [...form.tags, item.id] : form.tags.filter((value) => value !== item.id))} /> {item.name}</label>)}</fieldset>
            <div className="studio-writing-taxonomy">
              <p className="ds-muted text-sm">Add a draft category or tag.</p>
              <select className="ds-input" aria-label="Taxonomy type" value={taxonomyKind} onChange={(event) => setTaxonomyKind(event.target.value as "category" | "tag")}><option value="category">Category</option><option value="tag">Tag</option></select>
              <input className="ds-input" aria-label="Taxonomy name" placeholder="Name" maxLength={160} value={taxonomyName} onChange={(event) => setTaxonomyName(event.target.value)} />
              <input className="ds-input" aria-label="Taxonomy slug" placeholder="slug" maxLength={120} pattern="[a-zA-Z0-9_-]+" value={taxonomySlug} onChange={(event) => setTaxonomySlug(event.target.value)} />
              <button type="button" className="ds-button ds-button-secondary" onClick={() => void addTaxonomy()}>Add taxonomy</button>
            </div>
            <details className="rounded border p-3">
              <summary className="cursor-pointer font-medium">Manage categories and tags</summary>
              <p className="ds-muted mt-2 text-sm">Permanent deletion cannot be undone. A category used by articles must be reassigned first.</p>
              <div className="mt-3 grid gap-2">
                {categories.map((item) => <div key={`category-${item.id}`} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{item.name} <span className="ds-muted text-xs">category</span></span>
                  <PermanentDeleteButton itemName={item.name} onDelete={() => removeTaxonomyPermanently("category", item)} />
                </div>)}
                {tags.map((item) => <div key={`tag-${item.id}`} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{item.name} <span className="ds-muted text-xs">tag</span></span>
                  <PermanentDeleteButton itemName={item.name} onDelete={() => removeTaxonomyPermanently("tag", item)} />
                </div>)}
                {!categories.length && !tags.length && <p className="ds-muted text-sm">No categories or tags yet.</p>}
              </div>
            </details>
          </div>
        </Card>
        <Card>
          <h2 className="text-xl font-semibold">Media and authorship</h2>
          <div className="mt-4 grid gap-4">
            <label className="ds-label">Author ID<input className="ds-input" type="number" min={1} value={form.author ?? ""} onChange={(event) => set("author", Number(event.target.value) || null)} /></label>
            <div><p className="ds-label">Cover image</p><p className="ds-muted text-sm">{form.cover_asset_id ? `Selected asset ${form.cover_asset_id}` : "No cover selected"}</p>
              <div className="mt-2 flex flex-wrap gap-3"><MediaLibrary onSelect={(asset) => set("cover_asset_id", asset.id)} />
                {form.cover_asset_id && <button type="button" className="ds-button ds-button-secondary" onClick={() => set("cover_asset_id", null)}>Clear cover</button>}</div>
              <p className="ds-muted mt-2 text-sm">Published articles require a ready, public image.</p></div>
          </div>
        </Card>
        <Card>
          <h2 className="text-xl font-semibold">SEO</h2>
          <div className="mt-4 grid gap-4">
            <label className="ds-label">Meta title<input className="ds-input" maxLength={200} value={form.meta_title} onChange={(event) => set("meta_title", event.target.value)} /></label>
            <label className="ds-label">Meta description<textarea className="ds-input" rows={3} maxLength={300} value={form.meta_description} onChange={(event) => set("meta_description", event.target.value)} /></label>
            <label className="ds-label">Canonical URL<input className="ds-input" type="url" maxLength={500} value={form.canonical_url} onChange={(event) => set("canonical_url", event.target.value)} /></label>
            <label className="ds-check"><input type="checkbox" checked={form.noindex} onChange={(event) => set("noindex", event.target.checked)} /> Noindex this article</label>
          </div>
        </Card>
        {selected && <Card>
          <h2 className="text-xl font-semibold">Revision history</h2>
          {revisions.length === 0 ? <p className="ds-muted mt-2 text-sm">No revisions yet.</p> : <ol className="studio-writing-revisions mt-3" data-testid="revision-list">
            {revisions.map((entry) => <li key={entry.id}>
              <div><span className="font-medium">v{entry.revision}</span> · {entry.event} · {entry.actor}</div>
              <div className="ds-muted text-xs">{new Date(entry.created_at).toLocaleString()}</div>
              <button type="button" className="ds-link mt-1" data-testid={`restore-${entry.revision}`}
                disabled={restoring !== null || saving} onClick={() => void restore(entry)}>
                {restoring === entry.id ? "Restoring…" : "Restore this revision"}
              </button>
            </li>)}
          </ol>}
          <p className="ds-muted mt-2 text-sm">Restoring replaces editorial content but preserves current publication status, approval and publish time.</p>
        </Card>}
      </aside>
    </form>
  </div>;
}
