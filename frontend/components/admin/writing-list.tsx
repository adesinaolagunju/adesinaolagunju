"use client";

import Link from "next/link";
import { useConfirm } from "@/components/admin/ui/confirm";
import { useCallback, useEffect, useState } from "react";
import { Breadcrumbs, Card } from "@/components/design-system/primitives";
import { CrudList } from "@/components/admin/crud";
import { PermanentDeleteButton } from "@/components/admin/permanent-delete";
import { StatusChip } from "@/components/admin/status-chip";
import { studioRequest } from "@/lib/studio-client";
import type { AdminArticle, AdminTaxonomy, ArticlePage, WritingStatus } from "@/lib/writing";

const sorts = [
  { value: "updated", label: "Recently updated" },
  { value: "published", label: "Newest published" },
  { value: "title", label: "Title A–Z" },
  { value: "featured", label: "Featured first" },
];

type TaxonomyResponse = { results: AdminTaxonomy[] };

export function WritingList() {
  const confirm = useConfirm();
  const [data, setData] = useState<ArticlePage | null>(null);
  const [categories, setCategories] = useState<AdminTaxonomy[]>([]);
  const [tags, setTags] = useState<AdminTaxonomy[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState("updated");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      studioRequest<TaxonomyResponse>("/api/studio/writing-categories"),
      studioRequest<TaxonomyResponse>("/api/studio/writing-tags"),
    ]).then(([categoryData, tagData]) => {
      if (active) { setCategories(categoryData.results); setTags(tagData.results); }
    }).catch(() => { /* filters stay available as text inputs */ });
    return () => { active = false; };
  }, []);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), search: query, status, category, tag, sort });
    try {
      const result = await studioRequest<ArticlePage>(`/api/studio/writing-articles?${params}`);
      setData(result);
      setError("");
    } catch {
      setError("Unable to load articles. Check your connection and retry.");
    }
  }, [page, query, status, category, tag, sort]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: String(page), search: query, status, category, tag, sort });
    studioRequest<ArticlePage>(`/api/studio/writing-articles?${params}`)
      .then((result) => { if (active) { setData(result); setError(""); } })
      .catch(() => { if (active) setError("Unable to load articles. Check your connection and retry."); });
    return () => { active = false; };
  }, [page, query, status, category, tag, sort]);

  async function archive(item: AdminArticle) {
    if (!await confirm({ title: `Archive “${item.title}”? It will no longer be public.`, confirmLabel: "Archive", destructive: true })) return;
    try {
      await studioRequest(`/api/studio/writing-articles/${item.id}`, "DELETE", { expected_revision: item.revision });
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to archive this article.");
    }
  }

  async function removePermanently(item: AdminArticle) {
    try {
      await studioRequest(`/api/studio/writing-articles/${item.id}`, "DELETE", {
        expected_revision: item.revision, permanent: true, confirm: true,
      });
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete this article permanently.");
      throw reason;
    }
  }

  function resetPage<T>(setter: (value: T) => void) {
    return (value: T) => { setter(value); setPage(1); };
  }

  return <div className="space-y-7">
    <Breadcrumbs items={[{ label: "Studio", href: "/admin/dashboard" }, { label: "Writing" }]} />
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold">Writing</h1><p className="ds-muted mt-2">Manage editorial metadata, taxonomy and article content.</p></div>
      <Link className="ds-button ds-button-primary" href="/admin/insights/new">New article</Link>
    </header>
    {error && <div role="alert" className="ds-card"><p>{error}</p><button type="button" className="ds-link mt-2" onClick={() => void load()}>Retry loading</button></div>}
    <Card>
      <div className="studio-writing-filters">
        <label className="ds-label">Search<input className="ds-input" value={query} onChange={(event) => resetPage(setQuery)(event.target.value)} placeholder="Title, excerpt or slug" /></label>
        <label className="ds-label">Status<select className="ds-input" value={status} onChange={(event) => resetPage(setStatus)(event.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label>
        <label className="ds-label">Category<select className="ds-input" value={category} onChange={(event) => resetPage(setCategory)(event.target.value)}><option value="">All categories</option>{categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}</select></label>
        <label className="ds-label">Tag<select className="ds-input" value={tag} onChange={(event) => resetPage(setTag)(event.target.value)}><option value="">All tags</option>{tags.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}</select></label>
        <label className="ds-label">Sort<select className="ds-input" value={sort} onChange={(event) => resetPage(setSort)(event.target.value)}>{sorts.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
      </div>
      {!data ? <p role="status" className="mt-5">Loading articles…</p> : <div className="mt-5">
        <CrudList items={data.results} empty="No articles match these filters." columns={[
          { label: "Title", cell: (item) => <Link className="ds-link" href={`/admin/insights/${item.id}`}>{item.title}</Link> },
          { label: "Slug", cell: (item) => item.slug },
          { label: "Status", cell: (item) => <StatusChip status={item.status as WritingStatus} /> },
          { label: "Published", cell: (item) => item.publish_at ? new Date(item.publish_at).toLocaleDateString() : "Not scheduled" },
          { label: "Revision", cell: (item) => item.revision },
          { label: "Actions", cell: (item) => <div className="flex gap-3"><Link className="ds-link" href={`/admin/insights/${item.id}`}>Edit</Link><button type="button" className="ds-link" onClick={() => void archive(item)}>Archive</button><PermanentDeleteButton itemName={item.title} onDelete={() => removePermanently(item)} /></div> },
        ]} />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className="ds-button ds-button-secondary" disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>Previous</button>
          <span className="text-sm">Page {data.page} · {data.count} total · {data.pages} pages</span>
          <button type="button" className="ds-button ds-button-secondary" disabled={page * data.page_size >= data.count} onClick={() => setPage((n) => n + 1)}>Next</button>
        </div>
      </div>}
    </Card>
  </div>;
}
