"use client";

import { useDocumentTitle } from "@/components/shared/use-document-title";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Breadcrumbs, Card } from "@/components/design-system/primitives";
import { StatusChip } from "@/components/admin/status-chip";
import { studioRequest } from "@/lib/studio-client";
import type { PublicationStatus } from "@/lib/content";

type Counts = Record<PublicationStatus, number>;
type Overview = {
  counts: { profiles: Counts; settings: Counts; social_links: Counts };
  media_count: number;
  recent_profiles: { id: number; display_name: string; slug: string; status: PublicationStatus; revision: number; updated_at: string }[];
  activity: { event: string; entity_type: string; entity_id: number; revision: number; created_at: string; profile__display_name: string }[];
};

export default function AdminDashboard() {
  useDocumentTitle("Dashboard");
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    studioRequest<Overview>("/api/studio/overview").then((value) => { if (active) { setData(value); setError(""); } })
      .catch(() => { if (active) setError("Unable to load the overview. Check your connection and retry."); });
    return () => { active = false; };
  }, [attempt]);
  return <div className="space-y-8">
    <Breadcrumbs items={[{ label: "Studio", href: "/admin/dashboard" }, { label: "Overview" }]} />
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="ds-muted text-xs font-bold uppercase tracking-widest">Admin Studio</p><h1 className="mt-2 text-3xl font-semibold">Overview</h1><p className="ds-muted mt-2">A current view of your content.</p></div><div className="flex flex-wrap gap-2"><Link className="ds-button ds-button-primary" href="/admin/profiles">Manage profiles</Link><Link className="ds-button ds-button-secondary" href="/admin/analytics">Analytics and audit</Link><Link className="ds-button ds-button-secondary" href="/admin/privacy">Privacy settings</Link></div></header>
    {error ? <Card><p role="alert">{error}</p><button className="ds-button ds-button-secondary mt-4" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>Retry</button></Card> : !data ? <p role="status">Loading overview…</p> : <>
      <section aria-label="Content counts" className="grid gap-4 md:grid-cols-3">{([
        ["Profiles", data.counts.profiles], ["Site settings", data.counts.settings], ["Social links", data.counts.social_links],
      ] as [string, Counts][]).map(([label, counts]) => <Card key={label}><h2 className="font-semibold">{label}</h2><dl className="mt-4 grid grid-cols-3 gap-2 text-sm">{(["draft", "published", "archived"] as const).map((status) => <div key={status}><dt className="ds-muted capitalize">{status}</dt><dd className="mt-1 text-2xl font-semibold">{counts[status]}</dd></div>)}</dl></Card>)}</section>
      <p className="ds-muted text-sm">Media assets: {data.media_count}</p>
      <div className="grid gap-6 lg:grid-cols-2"><Card><div className="flex items-center justify-between gap-4"><h2 className="text-lg font-semibold">Recent profiles</h2><Link href="/admin/profiles" className="ds-link text-sm">View all</Link></div>{!data.recent_profiles.length ? <p className="ds-muted mt-5">No profiles yet.</p> : <div className="studio-table-wrap mt-4"><table className="studio-table"><thead><tr><th scope="col">Profile</th><th scope="col">Status</th><th scope="col">Revision</th></tr></thead><tbody>{data.recent_profiles.map((item) => <tr key={item.id}><td><Link className="ds-link" href={`/admin/profiles/${item.id}`}>{item.display_name}</Link></td><td><StatusChip status={item.status} /></td><td>{item.revision}</td></tr>)}</tbody></table></div>}</Card>
      <Card><h2 className="text-lg font-semibold">Recent activity</h2>{!data.activity.length ? <p className="ds-muted mt-5">No recorded content activity yet.</p> : <ol className="mt-4 space-y-4">{data.activity.map((event, index) => <li key={`${event.entity_type}-${event.entity_id}-${event.revision}-${index}`} className="border-b pb-3" style={{ borderColor: "var(--border)" }}><p className="text-sm"><strong>{event.profile__display_name}</strong> · {event.entity_type} {event.event}</p><p className="ds-muted mt-1 text-xs">Revision {event.revision} · <time dateTime={event.created_at}>{event.created_at.slice(0, 10)}</time></p></li>)}</ol>}</Card></div>
    </>}
  </div>;
}
