"use client";

import { useState, type FormEvent } from "react";
import { ConfirmDialog, EmptyState, ErrorBanner, formatDate, LoadingState, Pagination,
  StatusPill, useNewsletterFetch, WorkspaceHeader } from "./newsletter-shared";
import { studioRequest } from "@/lib/studio-client";

type Suppression = { id: number; email: string; reason: string; created_at: string; updated_at: string };
type SuppressionPage = { results: Suppression[]; page: number; pages: number; filtered_count: number;
  counts: Record<string, number> };
type Pending = { kind: "add"; email: string } | { kind: "remove"; row: Suppression };

export function NewsletterSuppression() {
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("");
  const [page, setPage] = useState(1);
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const query = new URLSearchParams({ search, reason, page: String(page) });
  const list = useNewsletterFetch<SuppressionPage>(`/api/studio/newsletter-suppressions?${query}`);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = email.trim();
    if (value) setPending({ kind: "add", email: value });
  }
  const confirmation = pending?.kind === "add"
    ? { title: "Suppress this address?", description: `${pending.email} will be marked do-not-email and any matching subscriber will be unsubscribed.`,
        label: "Add suppression", destructive: true }
    : pending ? { title: "Remove this admin suppression?", description: `${pending.row.email} will no longer be blocked by this administrator entry. Unsubscribe and privacy suppressions cannot be removed here.`,
        label: "Remove suppression", destructive: true }
      : { title: "", description: "", label: "Confirm", destructive: true };
  async function runAction() {
    if (!pending) return false;
    setBusy(true);
    try {
      if (pending.kind === "add") {
        await studioRequest("/api/studio/newsletter-suppressions", "POST", { email: pending.email, confirm: true });
        setEmail("");
        setMessage("Address suppressed.");
      } else {
        await studioRequest(`/api/studio/newsletter-suppressions/${pending.row.id}`, "DELETE", { confirm: true });
        setMessage("Administrator suppression removed.");
      }
      list.reload();
      return true;
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to update suppression.");
      return false;
    } finally { setBusy(false); }
  }
  return <div className="news-workspace-page">
    <WorkspaceHeader eyebrow="Newsletter workspace" title="Suppression"
      description="Do-not-email records. Consent-based and privacy suppressions are permanent protections." />
    {list.error && <ErrorBanner>{list.error}</ErrorBanner>}
    {message && <p className="news-notice" role="status">{message}</p>}
    <section className="ds-card" aria-labelledby="news-add-suppression-heading">
      <h2 id="news-add-suppression-heading">Add a suppression</h2>
      <p className="ds-muted">Use this for addresses that must never receive the newsletter. The address is validated and confirmed before any change.</p>
      <form onSubmit={submit} className="news-inline-form">
        <label className="ds-label news-inline-field">Email address<input className="ds-input" type="email" name="email" required
          maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" /></label>
        <button type="submit" className="ds-button ds-button-primary">Add suppression</button>
      </form>
    </section>
    {list.loading && <LoadingState label="Loading suppressions" />}
    {list.data && <><div className="news-stat-grid news-stat-grid--three">
      {["unsubscribe", "admin", "privacy"].map((item) => <div className="ds-card news-stat" key={item}>
        <span className="news-stat-label">{item} suppressions</span><strong>{(list.data?.counts[item] ?? 0).toLocaleString()}</strong></div>)}
    </div>
      <section className="ds-card news-filter-card" aria-labelledby="news-suppression-filters-heading">
        <h2 id="news-suppression-filters-heading">Find a suppression</h2>
        <div className="news-filters">
          <label className="ds-label">Search email<input className="ds-input" type="search" value={search} maxLength={254}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
          <label className="ds-label">Reason<select className="ds-input" value={reason} onChange={(event) => { setReason(event.target.value); setPage(1); }}>
            <option value="">All reasons</option><option value="unsubscribe">Unsubscribe</option>
            <option value="admin">Administrator</option><option value="privacy">Privacy</option></select></label>
          <button type="button" className="ds-button ds-button-secondary news-filter-reset"
            onClick={() => { setSearch(""); setReason(""); setPage(1); }}>Reset filters</button>
        </div>
      </section>
      <section className="ds-card news-table-card" aria-label="Suppression list">
        {list.data.results.length ? <div className="studio-table-wrap"><table className="studio-table news-table">
          <thead><tr><th scope="col">Email</th><th scope="col">Reason</th><th scope="col">Created</th><th scope="col">Updated</th>
            <th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{list.data.results.map((row) => <tr key={row.id}>
            <td className="news-strong">{row.email}</td>
            <td><StatusPill value={row.reason}>{row.reason === "unsubscribe" ? "Unsubscribed" : row.reason === "admin" ? "Administrator" : "Privacy"}</StatusPill></td>
            <td>{formatDate(row.created_at, true)}</td><td>{formatDate(row.updated_at, true)}</td>
            <td>{row.reason === "admin" ? <button type="button" className="ds-button ds-button-secondary news-small-button"
              onClick={() => setPending({ kind: "remove", row })}>Remove</button>
              : <span className="ds-muted">Protected</span>}</td>
          </tr>)}</tbody></table></div> : <EmptyState>No suppressions match these filters.</EmptyState>}
        <Pagination page={list.data.page} pages={list.data.pages} count={list.data.filtered_count}
          label="Suppression pages" onChange={setPage} />
      </section></>}
    <ConfirmDialog open={pending !== null} title={confirmation.title} description={confirmation.description}
      confirmLabel={confirmation.label} destructive={confirmation.destructive} busy={busy}
      onConfirm={runAction} onClose={() => setPending(null)} />
  </div>;
}
