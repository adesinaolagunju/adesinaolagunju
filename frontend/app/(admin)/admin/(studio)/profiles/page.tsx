"use client";

import { useDocumentTitle } from "@/components/shared/use-document-title";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Breadcrumbs, Card, Field } from "@/components/design-system/primitives";
import { CrudList, useUnsavedChanges } from "@/components/admin/crud";
import { StatusChip } from "@/components/admin/status-chip";
import { useStudioToast } from "@/components/admin/studio-shell";
import { studioRequest, StudioError } from "@/lib/studio-client";
import type { PublicationStatus } from "@/lib/content";

type Item = { id: number; slug: string; display_name: string; status: PublicationStatus; revision: number; updated_at: string };
type Page = { count: number; page: number; page_size: number; results: Item[] };

export default function ProfilesPage() {
  useDocumentTitle("Profiles");
  const [data, setData] = useState<Page | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createFieldErrors, setCreateFieldErrors] = useState<Record<string, string[]>>({});
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const toast = useStudioToast();
  useUnsavedChanges(!!name || !!slug);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), status, search: query });
      setData(await studioRequest<Page>(`/api/studio/profiles?${params}`));
      setError("");
    } catch { setError("Unable to load profiles. Check your connection and retry."); }
  }, [page, query, status]);
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ page: String(page), status, search: query });
    studioRequest<Page>(`/api/studio/profiles?${params}`)
      .then((result) => { if (active) { setData(result); setError(""); } })
      .catch(() => { if (active) setError("Unable to load profiles. Check your connection and retry."); });
    return () => { active = false; };
  }, [page, query, status]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setCreateError("");
    try {
      await studioRequest("/api/studio/profiles", "POST", { display_name: name, slug });
      setName(""); setSlug(""); dialog.current?.close(); toast("Draft profile created.");
      setPage(1); await load();
    } catch (reason) {
      if (reason instanceof StudioError && reason.fields) { setCreateFieldErrors(reason.fields); setCreateError("Please correct the highlighted fields."); }
      else { setCreateFieldErrors({}); setCreateError(reason instanceof Error ? reason.message : "Unable to create profile."); }
    }
    finally { setCreating(false); }
  }
  function closeDialog() {
    if ((name || slug) && !window.confirm("Discard the new profile details?")) return;
    setName(""); setSlug(""); setCreateError(""); setCreateFieldErrors({}); dialog.current?.close();
  }
  return <div className="space-y-7">
    <Breadcrumbs items={[{ label: "Studio", href: "/admin/dashboard" }, { label: "Profiles" }]} />
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-3xl font-semibold">Profiles</h1><p className="ds-muted mt-2">Create and maintain the site profile. This site supports a single profile.</p></div>{!data || data.count === 0 ? <button type="button" className="ds-button ds-button-primary" onClick={() => dialog.current?.showModal()}>New profile</button> : null}</header>
    {error && <div role="alert" className="ds-card"><p>{error}</p><button type="button" className="ds-link mt-2" onClick={() => void load()}>Retry loading</button></div>}
    <Card><div className="flex flex-wrap items-end gap-4"><label className="ds-label">Search<input className="ds-input" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Name or slug" /></label><label className="ds-label">Status<select className="ds-input" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></label></div>
      {!data ? <p role="status" className="mt-5">Loading profiles…</p> : <div className="mt-5"><CrudList items={data.results} empty="No profiles match these filters." columns={[
        { label: "Name", cell: (item) => <Link className="ds-link" href={`/admin/profiles/${item.id}`}>{item.display_name}</Link> },
        { label: "Slug", cell: (item) => item.slug },
        { label: "Status", cell: (item) => <StatusChip status={item.status} /> },
        { label: "Revision", cell: (item) => item.revision },
      ]} /><div className="mt-5 flex flex-wrap items-center gap-3"><button type="button" className="ds-button ds-button-secondary" disabled={page <= 1} onClick={() => setPage((n) => n - 1)}>Previous</button><span className="text-sm">Page {page} · {data.count} total</span><button type="button" className="ds-button ds-button-secondary" disabled={page * data.page_size >= data.count} onClick={() => setPage((n) => n + 1)}>Next</button></div></div>}
    </Card>
    <dialog ref={dialog} aria-labelledby="new-profile-title" onCancel={(event) => { event.preventDefault(); closeDialog(); }} className="ds-card m-auto w-[min(92vw,32rem)] backdrop:bg-black/60">
      <h2 id="new-profile-title" className="text-xl font-semibold">New draft profile</h2><form onSubmit={create} className="mt-5 grid gap-4"><Field id="profile-name" label="Display name" required maxLength={150} value={name} onChange={(event) => { setName(event.target.value); setCreateFieldErrors((c) => ({...c, display_name: []})); }} error={createFieldErrors.display_name?.[0]} /><Field id="profile-slug" label="Slug" required maxLength={120} pattern="[a-zA-Z0-9_-]+" hint="Letters, numbers, hyphens and underscores." value={slug} onChange={(event) => { setSlug(event.target.value); setCreateFieldErrors((c) => ({...c, slug: []})); }} error={createFieldErrors.slug?.[0]} />{createError && <p role="alert">{createError}</p>}<div className="flex flex-wrap gap-3"><button type="submit" disabled={creating} className="ds-button ds-button-primary">{creating ? "Creating…" : "Create draft"}</button><button type="button" className="ds-button ds-button-secondary" onClick={closeDialog}>Cancel</button></div></form>
    </dialog>
  </div>;
}
