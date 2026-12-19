"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FolderKanban, Plus } from "lucide-react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ListView, StudioPageHeader, type ListFilter, type ListItem } from "@/components/admin/ui/list-view";
import { useStudioToast } from "@/components/admin/studio-shell";
import { loadMediaIndex } from "@/components/admin/media/media-index";
import { safeImageUrl, type MediaAsset } from "@/components/admin/media-library";
import { studioRequest } from "@/lib/studio-client";
import { publicationDisplay } from "@/lib/publication";

type Row = { id: number; title: string; slug: string; status: string; featured: boolean; categories?: number[]; summary?: string; role?: string;
  updated_at?: string; revision: number; publish_at: string | null; attached_cover_asset_id?: number | null };

export function WorkList() {
  return <ConfirmProvider><WorkListBody /></ConfirmProvider>;
}

function WorkListBody() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [groups, setGroups] = useState<Map<number, string>>(new Map());
  const [media, setMedia] = useState<Map<number, MediaAsset>>(new Map());
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const profiles = await studioRequest<{ results: { id: number }[] }>("/api/studio/profiles");
      const profile = profiles.results[0]?.id ?? 0;
      const [data, skillGroups] = await Promise.all([
        studioRequest<{ results: Row[] }>(`/api/studio/portfolio-projects?profile=${profile}`),
        studioRequest<{ results: { id: number; name: string }[] }>(`/api/studio/career-skill-groups?profile=${profile}`).catch(() => ({ results: [] })),
      ]);
      setRows(data.results);
      setGroups(new Map(skillGroups.results.map((group) => [group.id, group.name])));
      setError("");
      // Cover thumbnails are a nicety: the list works without them.
      if (data.results.some((row) => row.attached_cover_asset_id)) loadMediaIndex().then(setMedia).catch(() => undefined);
    } catch { setError("Unable to load case studies. Check your connection and retry."); }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function bulk(ids: number[], change: "publish" | "unpublish" | "feature" | "unfeature" | "delete") {
    const label = { publish: "Publish", unpublish: "Unpublish", feature: "Feature", unfeature: "Unfeature", delete: "Delete" }[change];
    if (change !== "feature" && change !== "unfeature" && !(await confirm({ title: `${label} ${ids.length} case stud${ids.length === 1 ? "y" : "ies"}?`, description: change === "delete" ? "This cannot be undone." : undefined, confirmLabel: label, destructive: change !== "publish" }))) return;
    let failure = "";
    try {
      for (const id of ids) {
        const row = rows?.find((item) => item.id === id);
        if (!row) continue;
        if (change === "delete") await studioRequest(`/api/studio/portfolio-projects/${id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
        else if (change === "feature" || change === "unfeature") await studioRequest(`/api/studio/portfolio-projects/${id}`, "PATCH", { expected_revision: row.revision, featured: change === "feature" });
        else await studioRequest(`/api/studio/portfolio-projects/${id}`, "PATCH", { expected_revision: row.revision, status: change === "publish" ? "published" : "draft" });
      }
      toast(`${label} done.`);
    } catch (reason) { failure = reason instanceof Error ? reason.message : "Some items could not be changed."; }
    await load();
    if (failure) setError(failure);
  }

  const filters = useMemo<ListFilter<ListItem>[]>(() => {
    const byId = new Map((rows ?? []).map((row) => [row.id, row]));
    const used = [...new Set((rows ?? []).flatMap((row) => row.categories ?? []))].filter((id) => groups.has(id))
      .sort((a, b) => (groups.get(a) ?? "").localeCompare(groups.get(b) ?? ""));
    return [
      ...(used.length > 1 ? [{ id: "category", label: "Category", options: used.map((id) => ({ value: String(id), label: groups.get(id) ?? "" })),
        values: (item: ListItem) => (byId.get(item.id)?.categories ?? []).map(String) }] : []),
      { id: "featured", label: "Featured", options: [{ value: "yes", label: "Featured" }, { value: "no", label: "Not featured" }],
        values: (item: ListItem) => [item.featured ? "yes" : "no"] },
    ];
  }, [rows, groups]);

  if (error && rows === null) return <p role="alert" className="ds-card">{error}</p>;
  if (rows === null) return <p role="status" className="ds-muted">Loading case studies…</p>;
  const items: ListItem[] = rows.map((row) => {
    const asset = row.attached_cover_asset_id ? media.get(row.attached_cover_asset_id) : undefined;
    const url = asset && asset.visibility === "public" ? safeImageUrl(asset.url) : null;
    const categories = (row.categories ?? []).map((id) => groups.get(id)).filter(Boolean).join(", ");
    return { id: row.id, title: row.title, status: row.status, publishAt: row.publish_at, updated: row.updated_at ?? "", featured: row.featured,
      meta: [categories, row.role].filter(Boolean).join(" · "), thumbnail: url ? { url, alt: asset?.alt ?? "" } : null,
      viewHref: publicationDisplay({ status: row.status, publish_at: row.publish_at }) === "live" && row.slug ? `/work/${row.slug}` : null };
  });
  return <div className="grid gap-6">
    {error && <p role="alert" className="ds-card text-sm">{error}</p>}
    <StudioPageHeader title="Work" description="Case studies: the problem, the approach, and what came of it."
      actions={<Link className="ds-button ds-button-primary inline-flex items-center gap-2" href="/admin/work/new"><Plus size={16} aria-hidden="true" />New case study</Link>} />
    <ListView label="Case studies" storageKey="work" defaultView="cards" items={items} rowHref={(item) => `/admin/work/${item.id}`} filters={filters}
      bulkActions={[
        { label: "Publish", run: (ids) => bulk(ids, "publish") },
        { label: "Unpublish", run: (ids) => bulk(ids, "unpublish") },
        { label: "Feature", run: (ids) => bulk(ids, "feature") },
        { label: "Unfeature", run: (ids) => bulk(ids, "unfeature") },
        { label: "Delete", destructive: true, run: (ids) => bulk(ids, "delete") },
      ]}
      empty={{ title: "Add your first case study", body: "Case studies show what you built and why: the problem, your approach and the results.",
        where: "Published case studies appear on the Work page, and featured ones on your home page.", icon: <FolderKanban size={28} />,
        actionLabel: "Add your first case study", actionHref: "/admin/work/new" }} />
  </div>;
}
