"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { PenLine, Plus } from "lucide-react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ListView, StudioPageHeader, type ListFilter, type ListItem } from "@/components/admin/ui/list-view";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import { safeImageUrl, type MediaAsset } from "@/components/admin/media-library";
import { publicationDisplay } from "@/lib/publication";
import { BusyButton, FormDialog, SlugField, TextArea, TextField, useBusyAction } from "@/components/admin/ui/index";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError } from "@/lib/studio-client";
import type { AdminArticle, AdminTaxonomy } from "@/lib/writing";
import { slugify } from "@/lib/slug";

type Row = { id: number; title: string; slug?: string; status: string; publish_at: string | null; updated_at: string; category: number; revision: number;
  featured?: boolean; attached_cover_asset_id?: number | null };

export function InsightsList() {
  return <ConfirmProvider><InsightsListBody /></ConfirmProvider>;
}

function InsightsListBody() {
  const [tab, setTab] = useState<"articles" | "topics">("articles");
  return <div className="grid gap-6">
    <StudioPageHeader title="Insights" description="Essays and notes, and the topics and tags that group them."
      actions={<Link className="ds-button ds-button-primary inline-flex items-center gap-2" href="/admin/insights/new"><Plus size={16} aria-hidden="true" />New article</Link>} />
    <div role="tablist" aria-label="Insights sections" className="flex gap-2">
      <button role="tab" type="button" aria-selected={tab === "articles"} className={tab === "articles" ? "ds-button ds-button-primary" : "ds-button ds-button-secondary"} onClick={() => setTab("articles")}>Articles</button>
      <button role="tab" type="button" aria-selected={tab === "topics"} className={tab === "topics" ? "ds-button ds-button-primary" : "ds-button ds-button-secondary"} onClick={() => setTab("topics")}>Topics &amp; tags</button>
    </div>
    {tab === "articles" ? <ArticleList /> : <TopicsAndTags />}
  </div>;
}

function ArticleList() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [topics, setTopics] = useState<Record<number, string>>({});
  const [media, setMedia] = useState<Map<number, MediaAsset>>(new Map());
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const [articles, categories] = await Promise.all([
        studioRequest<{ results: Row[] }>("/api/studio/writing-articles?page=1"),
        studioRequest<{ results: AdminTaxonomy[] }>("/api/studio/writing-categories"),
      ]);
      setRows(articles.results);
      setTopics(Object.fromEntries(categories.results.map((topic) => [topic.id, topic.name])));
      setError("");
      // Cover thumbnails are a nicety: the list works without them.
      if (articles.results.some((row) => row.attached_cover_asset_id)) loadMediaIndex().then(setMedia).catch(() => undefined);
    } catch { setError("Unable to load articles. Check your connection and retry."); }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function bulk(ids: number[], change: "publish" | "unpublish" | "delete") {
    const label = change === "delete" ? "Delete" : change === "publish" ? "Publish" : "Unpublish";
    if (!(await confirm({ title: `${label} ${ids.length} article${ids.length === 1 ? "" : "s"}?`, description: change === "delete" ? "This cannot be undone." : undefined, confirmLabel: label, destructive: change === "delete" }))) return;
    let failure = "";
    for (const id of ids) {
      const row = rows?.find((item) => item.id === id);
      if (!row) continue;
      try {
        if (change === "delete") await studioRequest(`/api/studio/writing-articles/${id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
        else await studioRequest<AdminArticle>(`/api/studio/writing-articles/${id}`, "PATCH", { expected_revision: row.revision, status: change === "publish" ? "published" : "draft", ...(change === "publish" ? {} : { publish_at: null }) });
      } catch (reason) {
        failure = reason instanceof StudioError && reason.status === 409 ? "An article changed elsewhere. Reload and try again." : "Some articles could not be changed.";
      }
    }
    if (!failure) toast(`${label} done.`);
    await load();
    if (failure) setError(failure);
  }

  const filters = useMemo<ListFilter<ListItem>[]>(() => {
    const byId = new Map((rows ?? []).map((row) => [row.id, row]));
    const used = [...new Set((rows ?? []).map((row) => row.category))].filter((id) => topics[id]).sort((a, b) => topics[a].localeCompare(topics[b]));
    return [
      ...(used.length > 1 ? [{ id: "topic", label: "Topic", options: used.map((id) => ({ value: String(id), label: topics[id] })),
        values: (item: ListItem) => [String(byId.get(item.id)?.category ?? "")] }] : []),
      { id: "featured", label: "Featured", options: [{ value: "yes", label: "Featured" }, { value: "no", label: "Not featured" }],
        values: (item: ListItem) => [item.featured ? "yes" : "no"] },
    ];
  }, [rows, topics]);

  if (error && rows === null) return <p role="alert" className="ds-card">{error}</p>;
  if (rows === null) return <p role="status" className="ds-muted">Loading articles…</p>;
  const items: ListItem[] = rows.map((row) => {
    const asset = row.attached_cover_asset_id ? media.get(row.attached_cover_asset_id) : undefined;
    const url = asset && asset.visibility === "public" ? safeImageUrl(asset.url) : null;
    return { id: row.id, title: row.title, status: row.status, publishAt: row.publish_at, updated: row.updated_at, featured: Boolean(row.featured),
      meta: topics[row.category] ?? "No topic", thumbnail: url ? { url, alt: asset?.alt ?? "" } : null,
      viewHref: publicationDisplay({ status: row.status, publish_at: row.publish_at }) === "live" && row.slug ? `/insights/${row.slug}` : null };
  });
  return <div className="grid gap-4">
    {error && <p role="alert" className="ds-card text-sm">{error}</p>}
    <ListView label="Articles" storageKey="insights" defaultView="cards" items={items} rowHref={(item) => `/admin/insights/${item.id}`} filters={filters}
      bulkActions={[
        { label: "Publish", run: (ids) => bulk(ids, "publish") },
        { label: "Unpublish", run: (ids) => bulk(ids, "unpublish") },
        { label: "Delete", destructive: true, run: (ids) => bulk(ids, "delete") },
      ]}
      empty={{ title: "Write your first article", body: "Share what you know: essays, notes and lessons from your work.",
        where: "Published articles appear on the Insights page, in search and in your RSS feed.", icon: <PenLine size={28} />,
        actionLabel: "Write your first article", actionHref: "/admin/insights/new" }} />
  </div>;
}

function TopicsAndTags() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const [kind, setKind] = useState<"topics" | "tags">("topics");
  const [items, setItems] = useState<AdminTaxonomy[]>([]);
  const [profile, setProfile] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [manual, setManual] = useState(false);
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [adding, setAdding] = useState(false);
  /** The topic or tag being edited; null when adding a new one. */
  const [editing, setEditing] = useState<AdminTaxonomy | null>(null);
  const actions = useBusyAction();
  const path = kind === "topics" ? "writing-categories" : "writing-tags";
  const load = useCallback(async () => {
    const [data, profiles] = await Promise.all([
      studioRequest<{ results: AdminTaxonomy[] }>(`/api/studio/${path}`),
      studioRequest<{ results: { id: number }[] }>("/api/studio/profiles"),
    ]);
    setItems(data.results);
    setProfile(profiles.results[0]?.id ?? null);
  }, [path]);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const noun = kind === "topics" ? "Topic" : "Tag";
  function openNew() {
    setEditing(null); setName(""); setSlug(""); setManual(false); setDescription(""); setErrors({}); setAdding(true);
  }
  function openEdit(item: AdminTaxonomy) {
    setEditing(item); setName(item.name); setSlug(item.slug); setManual(true); setDescription(item.description ?? ""); setErrors({}); setAdding(true);
  }
  /** Save as a draft or publish: the button pressed sets the status. */
  async function save(target: "draft" | "published") {
    await actions.run(target, async () => {
      const body = { name, slug, description: kind === "topics" ? description : "", status: target };
      try {
        if (editing) await studioRequest(`/api/studio/${path}/${editing.id}`, "PATCH", { ...body, expected_revision: editing.revision, ...(target === "draft" ? { publish_at: null } : {}) });
        else await studioRequest(`/api/studio/${path}`, "POST", { ...body, profile, publish_at: null });
        setAdding(false); setEditing(null); setErrors({});
        toast(target === "published" ? `${noun} published.` : `${noun} saved as draft.`);
        await load();
      } catch (reason) {
        if (reason instanceof StudioError && reason.status === 409) setErrors({ name: ["This changed elsewhere. Close, and open it again."] });
        else if (reason instanceof StudioError && reason.fields) setErrors(reason.fields);
        else setErrors({ name: ["Unable to save. Check the name and try again."] });
      }
    });
  }
  async function remove(item: AdminTaxonomy) {
    if (!(await confirm({ title: `Delete “${item.name}”?`, description: kind === "topics" ? "This cannot be undone. A topic that still has articles cannot be deleted." : "This cannot be undone. Articles that use it lose this tag.", confirmLabel: "Delete", destructive: true }))) return;
    await actions.run(`delete-${item.id}`, async () => {
      try {
        await studioRequest(`/api/studio/${path}/${item.id}`, "DELETE", { expected_revision: item.revision, permanent: true, confirm: true });
        toast(kind === "topics" ? "Topic deleted." : "Tag deleted.");
        await load();
      } catch (reason) { setErrors({ name: [reason instanceof Error ? reason.message : "Unable to delete."] }); }
    });
  }
  return <section className="grid gap-6" aria-label="Topics and tags">
    <div role="group" aria-label="Kind" className="flex gap-2">
      <button type="button" aria-pressed={kind === "topics"} className={kind === "topics" ? "ds-button ds-button-primary" : "ds-button ds-button-secondary"} onClick={() => setKind("topics")}>Topics</button>
      <button type="button" aria-pressed={kind === "tags"} className={kind === "tags" ? "ds-button ds-button-primary" : "ds-button ds-button-secondary"} onClick={() => setKind("tags")}>Tags</button>
      <button type="button" className="ds-button ds-button-primary ml-auto" onClick={openNew}>{kind === "topics" ? "New topic" : "New tag"}</button>
    </div>
    <ul className="grid gap-2">{items.map((item) => <li key={item.id} className="ds-card flex flex-wrap items-center justify-between gap-3">
      <span><span className="font-medium">{item.name}</span> <span className="ds-muted text-sm">{item.status}</span></span>
      <span className="flex gap-2">
      <button type="button" className="ds-button ds-button-secondary studio-small-button" disabled={actions.busy} onClick={() => openEdit(item)}>Edit<span className="sr-only"> {item.name}</span></button>
      <BusyButton className="ds-button ds-button-secondary studio-small-button text-danger" busy={actions.pending === `delete-${item.id}`} busyText="Deleting…" disabled={actions.busy}
        onClick={() => void remove(item)}>Delete<span className="sr-only"> {item.name}</span></BusyButton>
      </span>
    </li>)}</ul>
    <FormDialog open={adding} title={editing ? `Edit ${noun.toLowerCase()}` : `New ${noun.toLowerCase()}`} onRequestClose={() => setAdding(false)}>
    <form onSubmit={(event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void save(editing?.status === "published" ? "published" : "draft"); }} className="flex flex-col gap-4" aria-label={editing ? `Edit ${noun.toLowerCase()}` : `New ${noun.toLowerCase()}`}>
      <TextField label="Name" required maxLength={160} value={name} error={errors.name?.[0]} onChange={(event) => { setName(event.target.value); if (!manual) setSlug(slugify(event.target.value)); }} />
      <details className="rounded-lg border p-4"><summary className="cursor-pointer font-medium">More options</summary>
        <div className="mt-4 grid gap-4"><SlugField title={name} value={slug} manual={manual} error={errors.slug?.[0]} onChange={(value, isManual) => { setSlug(value); setManual(isManual); }} /></div></details>
      {kind === "topics" && <TextArea label="Description" hint="Shown on the topic page." value={description} onChange={(event) => setDescription(event.target.value)} error={errors.description?.[0]} />}
      {editing && <p className="ds-muted text-sm">Now: {editing.status === "published" ? "Published" : "Draft"}</p>}
      <div className="studio-dialog-actions">
        <button type="button" className="ds-button ds-button-secondary" disabled={actions.busy} onClick={() => setAdding(false)}>Cancel</button>
        <BusyButton className="ds-button ds-button-secondary" busy={actions.pending === "draft"} busyText="Saving…" disabled={actions.busy}
          onClick={() => void save("draft")}>
          {editing?.status === "published" ? "Unpublish" : "Save as draft"}</BusyButton>
        <BusyButton className="ds-button ds-button-primary" busy={actions.pending === "published"} busyText="Publishing…" disabled={actions.busy}
          onClick={() => void save("published")}>
          {editing?.status === "published" ? "Update" : "Publish"}</BusyButton>
      </div>
    </form>
    </FormDialog>
  </section>;
}
