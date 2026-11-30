"use client";

import Link from "next/link";
import { useState } from "react";
import { BackLink, EmptyState, ErrorBanner, formatDate, LoadingState, ProgressMeter, StatusPill,
  useNewsletterFetch, WorkspaceHeader } from "./newsletter-shared";

type Overview = {
  subscribers: { total: number; confirmed: number; pending: number; unsubscribed: number; suppressed: number };
  growth: { month: string; new: number; total: number }[];
  campaigns: { total: number; by_status: Record<string, number>; recent: {
    id: number; title: string; subject: string; status: string; updated_at: string;
    recipients: number; accepted: number; failed: number; uncertain: number;
  }[] };
  deliveries: { total: number; provider_accepted: number; in_progress: number; failed: number;
    uncertain: number; skipped: number; cancelled: number; retryable: number };
  outbox: Record<string, number>;
  generated_at: string;
  note: string;
};

function GrowthChart({ points }: { points: Overview["growth"] }) {
  const [metric, setMetric] = useState<"total" | "new">("total");
  const [selected, setSelected] = useState(0);
  if (!points.length) return <EmptyState>No subscriber growth has been recorded yet.</EmptyState>;
  const index = Math.min(selected, points.length - 1);
  const values = points.map((point) => point[metric]);
  const maximum = Math.max(1, ...values);
  const active = points[index];
  return <div className="news-chart">
    <div className="news-chart-toolbar">
      <div className="news-segmented" role="group" aria-label="Growth measure">
        <button type="button" aria-pressed={metric === "total"} onClick={() => setMetric("total")}>Total</button>
        <button type="button" aria-pressed={metric === "new"} onClick={() => setMetric("new")}>New this month</button>
      </div>
      <p className="ds-muted">{formatDate(active.month)} · <strong>{active[metric].toLocaleString()}</strong> {metric === "total" ? "total subscribers" : "new subscribers"}</p>
    </div>
    <div className="news-chart-bars" aria-label={`Subscriber growth chart showing ${metric === "total" ? "cumulative totals" : "monthly signups"}`}>
      {points.map((point, position) => <button key={point.month} type="button"
        className={`news-chart-bar${position === index ? " is-selected" : ""}`}
        style={{ height: `${Math.max(5, (point[metric] / maximum) * 100)}%` }}
        aria-label={`${formatDate(point.month)}: ${point[metric]} ${metric === "total" ? "total" : "new"} subscribers`}
        aria-pressed={position === index}
        onMouseEnter={() => setSelected(position)} onFocus={() => setSelected(position)} onClick={() => setSelected(position)}>
        <span className="news-chart-bar-value">{point[metric]}</span>
      </button>)}
    </div>
    <table className="sr-only"><caption>Monthly subscriber growth</caption><thead><tr><th scope="col">Month</th><th scope="col">New</th><th scope="col">Total</th></tr></thead>
      <tbody>{points.map((point) => <tr key={point.month}><th scope="row">{formatDate(point.month)}</th><td>{point.new}</td><td>{point.total}</td></tr>)}</tbody></table>
  </div>;
}

function StatusBreakdown({ summary }: { summary: Overview["subscribers"] }) {
  const rows = [
    { label: "Confirmed", value: summary.confirmed, tone: "green" },
    { label: "Pending confirmation", value: summary.pending, tone: "amber" },
    { label: "Unsubscribed", value: summary.unsubscribed, tone: "red" },
    { label: "Suppressed addresses", value: summary.suppressed, tone: "neutral" },
  ];
  return <div className="news-breakdown">{rows.map((row) => {
    const percent = summary.total > 0 ? Math.min(100, Math.round((row.value / summary.total) * 100)) : 0;
    return <div className="news-breakdown-row" key={row.label}>
      <div><span>{row.label}</span><strong>{row.value.toLocaleString()}</strong></div>
      <div className={`news-progress-track news-progress-${row.tone}`} role="img" aria-label={`${row.label}: ${percent}% of all subscribers`}>
        <span style={{ width: `${percent}%` }} />
      </div>
    </div>;
  })}</div>;
}

export function NewsletterOverview() {
  const { data, error, loading } = useNewsletterFetch<Overview>("/api/studio/newsletter-overview");
  const subscriberCards = data ? [
    { label: "Total subscribers", value: data.subscribers.total },
    { label: "Confirmed", value: data.subscribers.confirmed },
    { label: "Pending", value: data.subscribers.pending },
    { label: "Unsubscribed", value: data.subscribers.unsubscribed },
    { label: "Suppressed", value: data.subscribers.suppressed },
  ] : [];
  const deliveryCards = data ? [
    { label: "Provider accepted", value: data.deliveries.provider_accepted, note: "Provider received; inbox not confirmed" },
    { label: "In progress", value: data.deliveries.in_progress, note: "Queued, processing or retry scheduled" },
    { label: "Failed", value: data.deliveries.failed, note: `${data.deliveries.retryable} safely retryable` },
    { label: "Uncertain", value: data.deliveries.uncertain, note: "Not retried automatically" },
    { label: "Skipped / cancelled", value: data.deliveries.skipped + data.deliveries.cancelled, note: "Not delivered" },
  ] : [];
  return <div className="news-workspace-page">
    <WorkspaceHeader eyebrow="Newsletter workspace" title="Overview"
      description="Current, private newsletter data. Nothing on this page is estimated or simulated."
      actions={<Link className="ds-button ds-button-primary" href="/admin/newsletter/campaigns/new">Create campaign</Link>} />
    <BackLink href="/admin/dashboard">Back to Studio overview</BackLink>
    {error && <ErrorBanner>{error}</ErrorBanner>}
    {loading && <LoadingState />}
    {data && <>
      <section aria-labelledby="news-audience-heading" className="news-section">
        <div className="news-section-head"><h2 id="news-audience-heading">Audience</h2>
          <Link className="ds-link" href="/admin/newsletter/subscribers">Manage subscribers →</Link></div>
        <div className="news-stat-grid news-stat-grid--five">{subscriberCards.map((card) => <div className="ds-card news-stat" key={card.label}>
          <span className="news-stat-label">{card.label}</span><strong>{card.value.toLocaleString()}</strong></div>)}</div>
        <div className="news-two-column">
          <div className="ds-card"><h3>Subscriber growth</h3><GrowthChart points={data.growth} /></div>
          <div className="ds-card"><h3>Status breakdown</h3><StatusBreakdown summary={data.subscribers} /></div>
        </div>
      </section>
      <section aria-labelledby="news-delivery-heading" className="news-section">
        <div className="news-section-head"><h2 id="news-delivery-heading">Delivery health</h2>
          <Link className="ds-link" href="/admin/newsletter/delivery-reports">Open delivery reports →</Link></div>
        <div className="news-stat-grid news-stat-grid--five">{deliveryCards.map((card) => <div className="ds-card news-stat" key={card.label}>
          <span className="news-stat-label">{card.label}</span><strong>{card.value.toLocaleString()}</strong>
          <span className="ds-muted news-stat-note">{card.note}</span></div>)}</div>
        <div className="news-notice" role="note">{data.note}</div>
      </section>
      <section aria-labelledby="news-activity-heading" className="news-section news-two-column">
        <div className="ds-card"><div className="news-section-head"><h3 id="news-activity-heading">Campaign activity</h3>
          <Link className="ds-link" href="/admin/newsletter/campaigns">All campaigns →</Link></div>
          {data.campaigns.recent.length ? <ul className="news-activity-list">{data.campaigns.recent.map((campaign) => {
            const total = campaign.recipients;
            return <li key={campaign.id}>
              <div><Link className="news-activity-title" href={`/admin/newsletter/campaigns/${campaign.id}`}>
                {campaign.title || campaign.subject}</Link><StatusPill value={campaign.status} />
                <p className="ds-muted">{formatDate(campaign.updated_at, true)} · {campaign.recipients} recipients</p></div>
              <ProgressMeter accepted={campaign.accepted} total={total} label={`${campaign.title} provider acceptance`} />
              <p className="ds-muted news-activity-detail">{campaign.failed} failed · {campaign.uncertain} uncertain</p>
            </li>;
          })}</ul> : <EmptyState>No campaigns have been created yet.</EmptyState>}
        </div>
        <div className="ds-card"><h3>Campaign and queue status</h3>
          <p><strong>{data.campaigns.total}</strong> total campaigns</p>
          <ul className="news-key-list">{Object.entries(data.campaigns.by_status).map(([status, count]) =>
            <li key={status}><StatusPill value={status} /><span>{count.toLocaleString()}</span></li>)}</ul>
          <h4>Transactional outbox</h4>
          {Object.keys(data.outbox).length ? <ul className="news-key-list">{Object.entries(data.outbox).map(([state, count]) =>
            <li key={state}><StatusPill value={state} /><span>{count.toLocaleString()}</span></li>)}</ul>
            : <p className="ds-muted">No queued transactional messages.</p>}
          <p className="ds-muted news-updated">Updated {formatDate(data.generated_at, true)}</p>
        </div>
      </section>
    </>}
  </div>;
}
