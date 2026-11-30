"use client";

import { useState } from "react";
import { ConfirmDialog, EmptyState, ErrorBanner, formatDate, LoadingState, Pagination, StatusPill,
  useNewsletterFetch, WorkspaceHeader } from "./newsletter-shared";
import { studioRequest } from "@/lib/studio-client";

type Attempt = {
  started_at: string | null; finished_at: string | null; outcome: string; failure_class: string;
  provider_status: number | null; provider_id: string; next_retry_at: string | null;
};
type Delivery = {
  id: number; campaign_id: number; campaign_title: string; campaign_status: string;
  subscriber_email: string; state: string; attempts: number; attempted_at: string | null;
  sent_at: string | null; next_retry_at: string | null; failure_class: string;
  provider_status: number | null; provider_id: string;
  retry_allowed: boolean; retry_reason: string; attempt_log: Attempt[];
};
type DeliveryPage = {
  results: Delivery[]; page: number; pages: number; filtered_count: number;
  counts: Record<string, number>; campaigns: { id: number; title: string }[];
};
type Pending = { kind: "retry" | "pause" | "resume" | "cancel"; row: Delivery };

export function NewsletterDeliveryReports() {
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");
  const [campaign, setCampaign] = useState("");
  const [page, setPage] = useState(1);
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const query = new URLSearchParams({ search, state, campaign, page: String(page) });
  const list = useNewsletterFetch<DeliveryPage>(`/api/studio/newsletter-deliveries?${query}`);
  const counts = list.data?.counts ?? {};
  const inProgress = (counts.pending ?? 0) + (counts.processing ?? 0) + (counts.retry_scheduled ?? 0);
  const cards = [
    { label: "Provider accepted", value: counts.accepted ?? 0 },
    { label: "In progress", value: inProgress },
    { label: "Failed", value: counts.failed ?? 0 },
    { label: "Uncertain", value: counts.uncertain ?? 0 },
    { label: "Skipped", value: counts.skipped ?? 0 },
  ];
  function copy(): { title: string; description: string; label: string; destructive: boolean } {
    if (!pending) return { title: "", description: "", label: "Confirm", destructive: false };
    if (pending.kind === "retry") return {
      title: "Queue a bounded retry?", description: pending.row.retry_reason,
      label: "Queue retry", destructive: false,
    };
    if (pending.kind === "pause") return {
      title: "Pause this campaign?", description: `Outstanding deliveries for ${pending.row.campaign_title} stop being claimed until resumed.`,
      label: "Pause campaign", destructive: true,
    };
    if (pending.kind === "resume") return {
      title: "Resume this campaign?", description: `Pending deliveries for ${pending.row.campaign_title} become eligible again.`,
      label: "Resume campaign", destructive: false,
    };
    return {
      title: "Cancel outstanding deliveries?", description: `Undelivered messages for ${pending.row.campaign_title} are cancelled. Provider-accepted messages cannot be recalled.`,
      label: "Cancel outstanding", destructive: true,
    };
  }
  async function runAction() {
    if (!pending) return false;
    setBusy(true);
    try {
      if (pending.kind === "retry") {
        const result = await studioRequest<{ message?: string }>(`/api/studio/newsletter-deliveries/${pending.row.id}`,
          "POST", { confirm: true });
        setMessage(result.message || "Retry queued.");
      } else {
        await studioRequest(`/api/studio/newsletter-campaigns/${pending.row.campaign_id}`, "POST",
          { action: pending.kind, confirm: true });
        setMessage("Campaign updated.");
      }
      list.reload();
      return true;
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to complete this action.");
      return false;
    } finally { setBusy(false); }
  }
  return <div className="news-workspace-page">
    <WorkspaceHeader eyebrow="Newsletter workspace" title="Delivery reports"
      description="Actual delivery states and provider responses. No delivery is reported as an inbox arrival." />
    {list.error && <ErrorBanner>{list.error}</ErrorBanner>}
    {message && <p className="news-notice" role="status">{message}</p>}
    {(counts.uncertain ?? 0) > 0 && <p className="news-notice news-notice--warning" role="alert">
      {counts.uncertain} uncertain outcome(s). These were not retried automatically because a duplicate email cannot be ruled out.</p>}
    {list.loading && <LoadingState label="Loading delivery reports" />}
    {list.data && <><div className="news-stat-grid news-stat-grid--five">{cards.map((card) => <div className="ds-card news-stat" key={card.label}>
      <span className="news-stat-label">{card.label}</span><strong>{card.value.toLocaleString()}</strong></div>)}</div>
      <section className="ds-card news-filter-card" aria-labelledby="news-delivery-filters-heading">
        <h2 id="news-delivery-filters-heading">Find a delivery</h2>
        <div className="news-filters">
          <label className="ds-label">Recipient or provider ID<input className="ds-input" type="search" value={search}
            maxLength={254} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
          <label className="ds-label">Delivery state<select className="ds-input" value={state} onChange={(event) => { setState(event.target.value); setPage(1); }}>
            <option value="">All states</option>{["accepted", "failed", "uncertain", "skipped", "pending", "processing",
              "retry_scheduled", "sent", "cancelled"].map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
          <label className="ds-label">Campaign<select className="ds-input" value={campaign} onChange={(event) => { setCampaign(event.target.value); setPage(1); }}>
            <option value="">All campaigns</option>{list.data.campaigns.map((item) =>
              <option key={item.id} value={item.id}>{item.title || `Campaign ${item.id}`}</option>)}</select></label>
          <button type="button" className="ds-button ds-button-secondary news-filter-reset"
            onClick={() => { setSearch(""); setState(""); setCampaign(""); setPage(1); }}>Reset filters</button>
        </div>
      </section>
      <section aria-label="Delivery history" className="news-delivery-list">
        {list.data.results.length ? list.data.results.map((row) => <article className="ds-card news-delivery-card" key={row.id}>
          <div className="news-delivery-head"><div><p className="news-eyebrow">{row.campaign_title}</p>
            <h2>{row.subscriber_email}</h2></div><StatusPill value={row.state} /></div>
          <dl className="news-mini-stats">
            <div><dt>Attempts</dt><dd>{row.attempts}</dd></div>
            <div><dt>Provider status</dt><dd>{row.provider_status ?? "—"}</dd></div>
            <div><dt>Attempted</dt><dd>{formatDate(row.attempted_at, true)}</dd></div>
            <div><dt>Next retry</dt><dd>{formatDate(row.next_retry_at, true)}</dd></div>
          </dl>
          {row.failure_class && <p className="ds-muted">Failure class: {row.failure_class}</p>}
          {row.state === "uncertain" && <p className="news-notice news-notice--warning" role="note">Outcome uncertain — not retried automatically.</p>}
          <details className="news-attempt-details"><summary>Attempt history ({row.attempt_log.length})</summary>
            {row.attempt_log.length ? <ol>{row.attempt_log.map((attempt, index) => <li key={`${attempt.started_at}-${index}`}>
              <StatusPill value={attempt.outcome} />
              <span>{formatDate(attempt.started_at, true)}</span>
              <span className="ds-muted">{attempt.failure_class || "No failure class"} · provider {attempt.provider_status ?? "none"}{attempt.provider_id ? ` · ${attempt.provider_id}` : ""}</span>
            </li>)}</ol> : <p className="ds-muted">No attempts recorded.</p>}
          </details>
          <div className="news-actions">
            {row.retry_allowed && <button type="button" className="ds-button ds-button-secondary news-small-button"
              onClick={() => setPending({ kind: "retry", row })}>Retry</button>}
            {!row.retry_allowed && row.state === "failed" && <span className="ds-muted news-action-note" title={row.retry_reason}>Retry unavailable</span>}
            {row.campaign_status === "sending" && <button type="button" className="ds-button ds-button-secondary news-small-button"
              onClick={() => setPending({ kind: "pause", row })}>Pause campaign</button>}
            {row.campaign_status === "paused" && <>
              <button type="button" className="ds-button ds-button-secondary news-small-button"
                onClick={() => setPending({ kind: "resume", row })}>Resume campaign</button>
              <button type="button" className="ds-button ds-button-secondary news-small-button"
                onClick={() => setPending({ kind: "cancel", row })}>Cancel outstanding</button></>}
          </div>
        </article>) : <EmptyState>No deliveries match these filters.</EmptyState>}
      </section>
      <Pagination page={list.data.page} pages={list.data.pages} count={list.data.filtered_count}
        label="Delivery report pages" onChange={setPage} />
      <p className="news-notice" role="note">Provider acceptance confirms the provider received a message; it does not confirm inbox delivery.</p>
    </>}
    <ConfirmDialog open={pending !== null} title={copy().title} description={copy().description}
      confirmLabel={copy().label} destructive={copy().destructive} busy={busy}
      onConfirm={runAction} onClose={() => setPending(null)} />
  </div>;
}
