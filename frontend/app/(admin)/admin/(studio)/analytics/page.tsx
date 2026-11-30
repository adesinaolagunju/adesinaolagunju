"use client";

import { useDocumentTitle } from "@/components/shared/use-document-title";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Breadcrumbs, Card } from "@/components/design-system/primitives";
import { studioRequest } from "@/lib/studio-client";
import type { AnalyticsOverview, AuditPage } from "@/lib/analytics";

const RANGES = [7, 30, 90] as const;

function ViewsChart({ series }: { series: { day: string; views: number }[] }) {
  const width = 720;
  const height = 180;
  const maximum = Math.max(1, ...series.map((item) => item.views));
  const step = width / Math.max(1, series.length);
  const barWidth = Math.max(1, step * 0.7);
  return <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily aggregate page views"
    className="mt-4 h-44 w-full" preserveAspectRatio="none">
    <line x1="0" x2={width} y1={height - 1} y2={height - 1} stroke="var(--border)" />
    {series.map((item, index) => {
      const barHeight = (item.views / maximum) * (height - 20);
      return <rect key={item.day} x={index * step + (step - barWidth) / 2} y={height - 1 - barHeight}
        width={barWidth} height={barHeight} fill="var(--brand-green)" opacity={item.views ? 0.9 : 0.15}>
        <title>{`${item.day}: ${item.views} views`}</title>
      </rect>;
    })}
  </svg>;
}

export default function AnalyticsPage() {
  useDocumentTitle("Analytics");
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [audit, setAudit] = useState<AuditPage | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const pendingKey = `${range}:${attempt}`;

  useEffect(() => {
    let active = true;
    Promise.all([
      studioRequest<AnalyticsOverview>(`/api/studio/analytics?days=${range}`),
      studioRequest<AuditPage>(`/api/studio/audit?days=${range}`),
    ]).then(([metrics, log]) => {
      if (!active) return;
      if (!metrics.available) throw new Error("unavailable");
      setOverview(metrics);
      setAudit(log);
      setError("");
      setLoadedKey(pendingKey);
    }).catch(() => {
      if (active) {
        setError("Analytics are unavailable. Check the connection and retry.");
        setLoadedKey(pendingKey);
      }
    });
    return () => { active = false; };
  }, [range, pendingKey]);

  return <div className="space-y-8">
    <Breadcrumbs items={[{ label: "Studio", href: "/admin/dashboard" }, { label: "Analytics and audit" }]} />
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="ds-muted text-xs font-bold uppercase tracking-widest">Insights</p><h1 className="mt-2 text-3xl font-semibold">Analytics and audit</h1>
        <p className="ds-muted mt-2">Aggregate counts from actual requests. No personal profiles or seeded metrics.</p></div>
      <div className="flex gap-2" role="group" aria-label="Date range">{RANGES.map((days) => <button key={days} type="button"
        className={`ds-button ${days === range ? "ds-button-primary" : "ds-button-secondary"}`}
        aria-pressed={days === range} onClick={() => setRange(days)}>{days} days</button>)}</div>
    </header>
    {loadedKey !== pendingKey ? <p role="status">Loading analytics…</p> : error ? <Card><p role="alert">{error}</p><button className="ds-button ds-button-secondary mt-4" onClick={() => setAttempt((n) => n + 1)}>Retry</button></Card> :
      !overview || !audit ? <p role="status">Analytics could not be displayed.</p> : <>
      <section className="grid gap-4 md:grid-cols-3" aria-label="Analytics summary">
        <Card><p className="ds-muted text-sm">Page views</p><p className="mt-2 text-3xl font-semibold">{overview.total_views}</p></Card>
        <Card><p className="ds-muted text-sm">Recorded events</p><p className="mt-2 text-3xl font-semibold">{overview.total_events}</p></Card>
        <Card><p className="ds-muted text-sm">Collection</p><p className="mt-2 text-lg font-semibold">{overview.collection_enabled ? "Enabled" : "Disabled"}</p></Card>
      </section>
      <Card><h2 className="text-lg font-semibold">Daily page views</h2>
        {overview.has_data ? <ViewsChart series={overview.series} /> :
          <p className="ds-muted mt-4" role="status">No page views were recorded in this date range. This is zero data, not an unavailable report.</p>}
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><h2 className="text-lg font-semibold">Top articles</h2>{!overview.top_articles.length ? <p className="ds-muted mt-4">No public article views in this range.</p> :
          <ol className="mt-4 space-y-3">{overview.top_articles.map((item) => <li key={item.slug} className="flex justify-between gap-4"><Link className="ds-link" href={`/articles/${item.slug}`}>{item.title}</Link><span>{item.views}</span></li>)}</ol>}</Card>
        <Card><h2 className="text-lg font-semibold">Top projects</h2>{!overview.top_projects.length ? <p className="ds-muted mt-4">No public project views in this range.</p> :
          <ol className="mt-4 space-y-3">{overview.top_projects.map((item) => <li key={item.slug} className="flex justify-between gap-4"><Link className="ds-link" href={`/portfolio/${item.slug}`}>{item.title}</Link><span>{item.views}</span></li>)}</ol>}</Card>
      </div>
      <Card><h2 className="text-lg font-semibold">Administrative audit</h2>
        {!audit.results.length ? <p className="ds-muted mt-4">No administrative mutations recorded in this range.</p> :
          <div className="studio-table-wrap mt-4"><table className="studio-table"><thead><tr><th scope="col">When</th><th scope="col">Actor</th><th scope="col">Action</th><th scope="col">Object</th><th scope="col">Result</th></tr></thead>
            <tbody>{audit.results.map((item) => <tr key={item.id}><td><time dateTime={item.timestamp}>{item.timestamp.slice(0, 10)}</time></td><td>{item.actor_username}</td><td>{item.action}</td><td>{item.object_type}{item.object_id ? ` ${item.object_id}` : ""}</td><td>{item.metadata.outcome ?? "recorded"}</td></tr>)}</tbody></table></div>}
      </Card>
    </>}
  </div>;
}
