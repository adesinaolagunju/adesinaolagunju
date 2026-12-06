"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ListView, type ListItem } from "@/components/admin/ui/list-view";
import { SlugField, TextArea, TextField, Select } from "@/components/admin/ui/index";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError } from "@/lib/studio-client";
import type { AdminArticle, AdminTaxonomy } from "@/lib/writing";
import { slugify } from "@/lib/slug";

type Row = { id: number; title: string; status: string; publish_at: string | null; updated_at: string; category: number; revision: number };

export function InsightsList() {
  return <ConfirmProvider><InsightsListBody /></ConfirmProvider>;
}

function InsightsListBody() {
  const [tab, setTab] = useState<"articles" | "topics">("articles");
  return <div className="grid gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold">Insights</h1><p className="ds-muted mt-2">Essays and notes, and the topics and tags that group them.</p></div>
      <Link className="ds-button ds-button-primary" href="/admin/insights/new">New article</Link>
    </header>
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
    } catch { setError("Unable to load articles. Check your connection and retry."); }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function bulk(ids: number[], change: "publish" | "unpublish" | "archive") {
    const label = change === "archive" ? "Archive" : change === "publish" ? "Publish" : "Unpublish";
    if (!(await confirm({ title: `${label} ${ids.length} article${ids.length === 1 ? "" : "s"}?`, description: change === "archive" ? "They will no longer be public." : undefined, confirmLabel: label, destructive: change === "archive" }))) return;
    for (const id of ids) {
      const row = rows?.find((item) => item.id === id);
      if (!row) continue;
      try {
        if (change === "archive") await studioRequest(`/api/studio/writing-articles/${id}`, "DELETE", { expected_revision: row.revision });
        else await studioRequest<AdminArticle>(`/api/studio/writing-articles/${id}`, "PATCH", { expected_revision: row.revision, status: change === "publish" ? "published" : "draft", ...(change === "publish" ? {} : { publish_at: null }) });
      } catch (reason) {
        setError(reason instanceof StudioError && reason.status === 409 ? "An article changed elsewhere. Reload and try again." : "Some articles could not be changed.");
      }
    }
    toast(`${label} done.`);
    await load();
  }

  if (error) return <p role="alert" className="ds-card">{error}</p>;
  if (rows === null) return <p role="status" className="ds-muted">Loading articles…</p>;
  const items: ListItem[] = rows.map((row) => ({ id: row.id, title: row.title, status: row.status, publishAt: row.publish_at, updated: row.updated_at }));
  return <ListView label="Articles" items={items} rowHref={(item) => `/admin/insights/${item.id}`}
    renderMeta={(item) => topics[rows.find((row) => row.id === item.id)?.category ?? -1] ?? "No topic"}
    bulkActions={[
      { label: "Publish", run: (ids) => bulk(ids, "publish") },
      { label: "Unpublish", run: (ids) => bulk(ids, "unpublish") },
      { label: "Archive", destructive: true, run: (ids) => bulk(ids, "archive") },
    ]}
    empty={{ title: "Write your first article", body: "Articles appear here and on the Insights page once published.", actionLabel: "Write your first article", actionHref: "/admin/insights/new" }} />;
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
  const [status, setStatus] = useState("draft");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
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

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await studioRequest(`/api/studio/${path}`, "POST", { profile, name, slug, description: kind === "topics" ? description : "", status: status === "published" ? "published" : "draft", publish_at: null });
      setName(""); setSlug(""); setDescription(""); setErrors({});
      toast(kind === "topics" ? "Topic saved." : "Tag saved.");
      await load();
    } catch (reason) {
      if (reason instanceof StudioError && reason.fields) setErrors(reason.fields);
      else setErrors({ name: ["Unable to save. Check the name and try again."] });
    }
  }
  async function remove(item: AdminTaxonomy) {
    if (!(await confirm({ title: `Delete “${item.name}”?`, description: "Articles that use it lose this label.", confirmLabel: "Delete", destructive: true }))) return;
    await studioRequest(`/api/studio/${path}/${item.id}`, "DELETE", { confirm: true, expected_revision: item.revision });
    await load();
  }
  return <section className="grid gap-6" aria-label="Topics and tags">
    <div role="group" aria-label="Kind" className="flex gap-2">
      <button type="button" aria-pressed={kind === "topics"} className={kind === "topics" ? "ds-button ds-button-primary" : "ds-button ds-button-secondary"} onClick={() => setKind("topics")}>Topics</button>
      <button type="button" aria-pressed={kind === "tags"} className={kind === "tags" ? "ds-button ds-button-primary" : "ds-button ds-button-secondary"} onClick={() => setKind("tags")}>Tags</button>
    </div>
    <ul className="grid gap-2">{items.map((item) => <li key={item.id} className="ds-card flex flex-wrap items-center justify-between gap-3">
      <span><span className="font-medium">{item.name}</span> <span className="ds-muted text-sm">{item.status}</span></span>
      <button type="button" className="ds-link text-sm text-red-700" onClick={() => void remove(item)}>Delete<span className="sr-only"> {item.name}</span></button>
    </li>)}</ul>
    <form onSubmit={create} className="ds-card grid max-w-xl gap-4" aria-label={kind === "topics" ? "New topic" : "New tag"}>
      <TextField label="Name" required maxLength={160} value={name} error={errors.name?.[0]} onChange={(event) => { setName(event.target.value); if (!manual) setSlug(slugify(event.target.value)); }} />
      <details className="rounded-lg border p-4"><summary className="cursor-pointer font-medium">More options</summary>
        <div className="mt-4 grid gap-4"><SlugField title={name} value={slug} manual={manual} error={errors.slug?.[0]} onChange={(value, isManual) => { setSlug(value); setManual(isManual); }} /></div></details>
      {kind === "topics" && <TextArea label="Description" hint="Shown on the topic page." value={description} onChange={(event) => setDescription(event.target.value)} error={errors.description?.[0]} />}
      <Select label="Status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="draft">Draft</option><option value="published">Published</option></Select>
      <div><button type="submit" className="ds-button ds-button-primary">Save {kind === "topics" ? "topic" : "tag"}</button></div>
    </form>
  </section>;
}
