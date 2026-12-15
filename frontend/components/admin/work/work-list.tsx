"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ConfirmProvider, useConfirm } from "@/components/admin/ui/confirm";
import { ListView, type ListItem } from "@/components/admin/ui/list-view";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest } from "@/lib/studio-client";

type Row = { id: number; title: string; status: string; featured: boolean; updated_at?: string; revision: number; publish_at: string | null };

export function WorkList() {
  return <ConfirmProvider><WorkListBody /></ConfirmProvider>;
}

function WorkListBody() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const profiles = await studioRequest<{ results: { id: number }[] }>("/api/studio/profiles");
      const data = await studioRequest<{ results: Row[] }>(`/api/studio/portfolio-projects?profile=${profiles.results[0]?.id ?? 0}`);
      setRows(data.results);
      setError("");
    } catch { setError("Unable to load case studies. Check your connection and retry."); }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  async function bulk(ids: number[], change: "publish" | "unpublish" | "delete") {
    const label = change === "publish" ? "Publish" : change === "unpublish" ? "Unpublish" : "Delete";
    if (!(await confirm({ title: `${label} ${ids.length} case stud${ids.length === 1 ? "y" : "ies"}?`, description: change === "delete" ? "This cannot be undone." : undefined, confirmLabel: label, destructive: change !== "publish" }))) return;
    let failure = "";
    try {
      for (const id of ids) {
        const row = rows?.find((item) => item.id === id);
        if (!row) continue;
        if (change === "delete") await studioRequest(`/api/studio/portfolio-projects/${id}`, "DELETE", { expected_revision: row.revision, permanent: true, confirm: true });
        else await studioRequest(`/api/studio/portfolio-projects/${id}`, "PATCH", { expected_revision: row.revision, status: change === "publish" ? "published" : "draft" });
      }
      toast(`${label} done.`);
    } catch (reason) { failure = reason instanceof Error ? reason.message : "Some items could not be changed."; }
    await load();
    if (failure) setError(failure);
  }

  if (error && rows === null) return <p role="alert" className="ds-card">{error}</p>;
  if (rows === null) return <p role="status" className="ds-muted">Loading case studies…</p>;
  const items: ListItem[] = rows.map((row) => ({ id: row.id, title: row.title, status: row.status, publishAt: row.publish_at, updated: row.updated_at ?? "" }));
  return <div className="grid gap-6">
    {error && <p role="alert" className="ds-card text-sm">{error}</p>}
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-3xl font-semibold">Work</h1><p className="ds-muted mt-2">Case studies: the problem, the approach, and what came of it.</p></div>
      <Link className="ds-button ds-button-primary" href="/admin/work/new">New case study</Link>
    </header>
    <ListView label="Case studies" items={items} rowHref={(item) => `/admin/work/${item.id}`}
      renderMeta={(item) => (rows.find((row) => row.id === item.id)?.featured ? "Featured" : "")}
      bulkActions={[
        { label: "Publish", run: (ids) => bulk(ids, "publish") },
        { label: "Unpublish", run: (ids) => bulk(ids, "unpublish") },
        { label: "Delete", destructive: true, run: (ids) => bulk(ids, "delete") },
      ]}
      empty={{ title: "Add your first case study", body: "Case studies show what you built and why. Publish them to show them on the Work page.", actionLabel: "Add your first case study", actionHref: "/admin/work/new" }} />
  </div>;
}
