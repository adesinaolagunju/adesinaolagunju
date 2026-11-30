"use client";

import { useState } from "react";
import { ConfirmDialog, DetailDrawer, EmptyState, ErrorBanner, formatDate, LoadingState, Pagination,
  StatusPill, useNewsletterFetch, WorkspaceHeader } from "./newsletter-shared";
import { studioRequest } from "@/lib/studio-client";

type Subscriber = {
  id: number; email: string; status: string; created_at: string;
  consent_requested_at: string | null; privacy_policy_version: string;
  confirmed_at: string | null; unsubscribed_at: string | null; suppressed?: boolean;
  history?: { event: string; privacy_policy_version: string; created_at: string }[];
};
type SubscriberPage = {
  results: Subscriber[]; page: number; pages: number; filtered_count: number;
  counts: { total: number; confirmed: number; pending: number; unsubscribed: number; suppressed: number };
  growth?: { month: string; total: number }[];
};

type Action = "suppress" | "unsuppress" | "delete";

export function NewsletterSubscribers() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("created");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const filters = new URLSearchParams({ search, status, sort, from, to });
  const list = useNewsletterFetch<SubscriberPage>(`/api/studio/newsletter-subscribers?${filters}&page=${page}`);
  const detail = useNewsletterFetch<Subscriber>(selectedId ? `/api/studio/newsletter-subscribers/${selectedId}` : null);
  const exportQuery = new URLSearchParams({ search, status, sort, from, to });
  const reset = () => { setSearch(""); setStatus(""); setSort("created"); setFrom(""); setTo(""); setPage(1); };
  const actionText: Record<Action, { title: string; description: string; label: string; destructive: boolean }> = {
    suppress: { title: "Suppress this address?", description: "All newsletter delivery to this address will stop. Existing consent is marked unsubscribed.", label: "Suppress address", destructive: true },
    unsuppress: { title: "Remove administrator suppression?", description: "This does not resubscribe the address. Only administrator suppressions can be removed here.", label: "Remove suppression", destructive: false },
    delete: { title: "Delete or anonymize this subscriber?", description: "The address is removed where possible, anonymized if delivery history references it, and suppression is preserved.", label: "Delete subscriber", destructive: true },
  };
  async function confirmAction() {
    if (!action || !selectedId) return false;
    setBusy(true);
    try {
      await studioRequest(`/api/studio/newsletter-subscribers/${selectedId}`, action === "delete" ? "DELETE" : "POST",
        action === "delete" ? { confirm: true } : { confirm: true, action });
      setMessage("Subscriber updated.");
      setSelectedId(null);
      list.reload();
      return true;
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to update this subscriber.");
      return false;
    } finally { setBusy(false); }
  }
  const detailData = detail.data;
  return <div className="news-workspace-page">
    <WorkspaceHeader eyebrow="Newsletter workspace" title="Subscribers"
      description="Private consent records. Search, filter and export only the data shown by the current filters."
      actions={<a className="ds-button ds-button-secondary" href={`/api/studio/newsletter-export?${exportQuery}`} download>Export CSV</a>} />
    {list.error && <ErrorBanner>{list.error}</ErrorBanner>}
    {message && <p className="news-notice" role="status">{message}</p>}
    {list.loading && <LoadingState label="Loading subscribers" />}
    {list.data && <><div className="news-stat-grid news-stat-grid--five">
      {Object.entries(list.data.counts).map(([label, value]) => <div className="ds-card news-stat" key={label}>
        <span className="news-stat-label">{label}</span><strong>{value.toLocaleString()}</strong></div>)}
    </div>
      <section className="ds-card news-filter-card" aria-labelledby="news-subscriber-filters-heading">
        <h2 id="news-subscriber-filters-heading">Find subscribers</h2>
        <div className="news-filters">
          <label className="ds-label">Search email<input className="ds-input" type="search" value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="name@example.com" maxLength={254} /></label>
          <label className="ds-label">Status<select className="ds-input" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="">All statuses</option><option value="confirmed">Confirmed</option>
            <option value="pending">Pending</option><option value="unsubscribed">Unsubscribed</option></select></label>
          <label className="ds-label">Sort<select className="ds-input" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
            <option value="created">Newest subscription</option><option value="confirmed">Confirmation date</option>
            <option value="status">Status</option></select></label>
          <label className="ds-label">From<input className="ds-input" type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} /></label>
          <label className="ds-label">To<input className="ds-input" type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} /></label>
          <button type="button" className="ds-button ds-button-secondary news-filter-reset" onClick={reset}>Reset filters</button>
        </div>
      </section>
      <section className="ds-card news-table-card" aria-label="Subscriber list">
        {list.data.results.length ? <div className="studio-table-wrap"><table className="studio-table news-table">
          <thead><tr><th scope="col" aria-sort={sort === "created" ? "descending" : undefined}>Email</th>
            <th scope="col" aria-sort={sort === "status" ? "ascending" : undefined}>Status</th>
            <th scope="col">Subscribed</th><th scope="col" aria-sort={sort === "confirmed" ? "descending" : undefined}>Confirmed</th>
            <th scope="col">Policy</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{list.data.results.map((subscriber) => <tr key={subscriber.id}>
            <td className="news-strong">{subscriber.email}</td><td><StatusPill value={subscriber.status} />
              {subscriber.suppressed && <span className="news-inline-badge">Suppressed</span>}</td>
            <td>{formatDate(subscriber.created_at)}</td><td>{formatDate(subscriber.confirmed_at)}</td>
            <td>{subscriber.privacy_policy_version || "—"}</td>
            <td><button type="button" className="ds-button ds-button-secondary news-small-button"
              onClick={() => { setMessage(""); setSelectedId(subscriber.id); }}>View details</button></td>
          </tr>)}</tbody></table></div> : <EmptyState>No subscribers match these filters.</EmptyState>}
        <Pagination page={list.data.page} pages={list.data.pages} count={list.data.filtered_count}
          label="Subscriber pages" onChange={setPage} />
      </section></>}
    <DetailDrawer open={selectedId !== null} title={detailData?.email || "Subscriber details"}
      onClose={() => { setSelectedId(null); setAction(null); }}>
      {detail.loading && <LoadingState label="Loading subscriber details" />}
      {detail.error && <ErrorBanner>{detail.error}</ErrorBanner>}
      {detailData && <div className="news-detail-grid">
        <div><h3>Consent</h3><dl className="news-detail-list">
          <dt>Status</dt><dd><StatusPill value={detailData.status} /></dd>
          <dt>Consent requested</dt><dd>{formatDate(detailData.consent_requested_at, true)}</dd>
          <dt>Confirmed</dt><dd>{formatDate(detailData.confirmed_at, true)}</dd>
          <dt>Unsubscribed</dt><dd>{formatDate(detailData.unsubscribed_at, true)}</dd>
          <dt>Policy version</dt><dd>{detailData.privacy_policy_version || "Not recorded"}</dd>
          <dt>Suppression</dt><dd>{detailData.suppressed ? "Active" : "None"}</dd>
        </dl></div>
        <div><h3>Consent history</h3>{detailData.history?.length ? <ol className="news-history">
          {detailData.history.map((event, index) => <li key={`${event.created_at}-${index}`}>
            <strong>{event.event}</strong><span className="ds-muted">{formatDate(event.created_at, true)} · {event.privacy_policy_version || "No policy version"}</span>
          </li>)}</ol> : <EmptyState>No consent events recorded.</EmptyState>}</div>
        <div className="news-detail-actions">
          {!detailData.suppressed && <button type="button" className="ds-button ds-button-secondary"
            onClick={() => setAction("suppress")}>Suppress address</button>}
          {detailData.suppressed && <button type="button" className="ds-button ds-button-secondary"
            onClick={() => setAction("unsuppress")}>Remove admin suppression</button>}
          <button type="button" className="ds-button news-button-danger" onClick={() => setAction("delete")}>Delete or anonymize</button>
        </div>
      </div>}
    </DetailDrawer>
    <ConfirmDialog open={action !== null} title={action ? actionText[action].title : ""}
      description={action ? actionText[action].description : ""} confirmLabel={action ? actionText[action].label : "Confirm"}
      destructive={action ? actionText[action].destructive : false} busy={busy}
      onConfirm={confirmAction} onClose={() => setAction(null)} />
  </div>;
}
