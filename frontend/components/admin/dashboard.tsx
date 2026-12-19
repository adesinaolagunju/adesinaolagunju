"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleAlert, CircleCheck, Circle, ExternalLink, Info } from "lucide-react";
import { useConfirm } from "@/components/admin/ui/confirm";
import { useStudioToast } from "@/components/admin/studio-shell";
import { QUICK_CREATE } from "@/components/admin/studio-nav";
import { BusyButton, useBusyAction } from "@/components/admin/ui/busy-button";
import { studioRequest, StudioError } from "@/lib/studio-client";
import { attentionGroups, greeting, nextSteps, weekTrend, type DashboardSummary } from "@/lib/dashboard";

type Attention = { kind: string; id: number | null; title: string; reason_code: string; reason_text: string; fix_url: string };
type AttentionData = { items: Attention[]; counts: Record<string, number> };
type Message = { id: number; subject: string; enquiry_type: string; status: string; created_at: string };
/** The audit endpoint returns { results: [{ id, actor_username, action, object_type, object_id, timestamp }] }. */
type AuditRow = { id: string; actor_username: string; action: string; object_type: string; object_id: string; timestamp: string };

/** "profile.updated" -> "Profile updated". */
function describeAction(action: string): string {
  const words = action.replace(/[._]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Edited";
}

/** A ring that shows the profile strength (0–100). Decorative: the number is also written next to it. */
function StrengthRing({ score }: { score: number }) {
  const radius = 34;
  const length = 2 * Math.PI * radius;
  return <svg className="dash-ring" viewBox="0 0 80 80" aria-hidden="true">
    <circle cx="40" cy="40" r={radius} className="dash-ring-track" />
    <circle cx="40" cy="40" r={radius} className="dash-ring-value" strokeDasharray={`${(score / 100) * length} ${length}`} transform="rotate(-90 40 40)" />
  </svg>;
}

/** The owner's home screen (phase R8): site status, profile strength, this week, what needs attention, quick create,
 * how much content there is, the latest messages and recent edits. */
export function Dashboard() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [attention, setAttention] = useState<AttentionData | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [error, setError] = useState("");
  const [now] = useState(() => new Date());
  const jobs = useBusyAction();

  const load = useCallback(async () => {
    setError("");
    const [dashboard, attentionData, inbox, log] = await Promise.allSettled([
      studioRequest<DashboardSummary>("/api/studio/dashboard"),
      studioRequest<AttentionData>("/api/studio/attention"),
      studioRequest<{ results: Message[] }>("/api/studio/contact-messages"),
      studioRequest<{ results?: AuditRow[] }>("/api/studio/audit?days=30"),
    ]);
    if (dashboard.status === "fulfilled") setSummary(dashboard.value);
    if (attentionData.status === "fulfilled") setAttention(attentionData.value);
    else setError("Unable to load what needs attention. Check your connection and retry.");
    if (inbox.status === "fulfilled") setMessages(inbox.value.results.slice(0, 4));
    if (log.status === "fulfilled") setAudit((log.value.results ?? []).slice(0, 6));
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const profile = summary?.profile ?? null;
  async function setLive(live: boolean) {
    if (!profile) return;
    const ok = await confirm(live
      ? { title: "Go live?", description: "Your public site becomes visible now. Pages update immediately.", confirmLabel: "Go live" }
      : { title: "Take the site offline?", description: "Nothing on your public site will be visible until you go live again. Pages stop showing your content.", confirmLabel: "Take site offline", destructive: true });
    if (!ok) return;
    await jobs.run(live ? "go-live" : "go-offline", async () => {
      try {
        await studioRequest(`/api/studio/profiles/${profile.id}`, "PATCH", {
          status: live ? "published" : "draft", ...(live ? { publish_at: new Date().toISOString() } : {}),
          expected_revision: profile.revision,
        });
        toast(live ? "Your site is live." : "Your site is offline.");
        await load();
      } catch (reason) {
        setError(reason instanceof StudioError && reason.status === 409
          ? "The profile changed elsewhere. Reload and try again."
          : "Unable to change the site status. Please retry.");
      }
    });
  }

  const live = profile?.status === "published";
  const groups = attention ? attentionGroups(attention.items) : [];
  const strength = summary?.strength ?? null;
  const steps = strength ? nextSteps(strength.checks, 3) : [];
  const trend = summary ? weekTrend(summary.week.views, summary.week.views_previous) : null;
  const firstName = profile?.display_name.split(" ")[0] ?? "";

  return <div className="dash">
    <header className="dash-head">
      <div>
        <p className="dash-greeting">{greeting(now)}{firstName ? `, ${firstName}` : ""}</p>
        <h1 className="dash-title">Dashboard</h1>
        <p className="ds-muted mt-1">What is live, what needs you, and where to go next.</p>
      </div>
      <a className="ds-button ds-button-secondary dash-view-site" href="/" target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" />View site<span className="sr-only"> (opens in a new tab)</span></a>
    </header>
    {error && <p role="alert" className="dash-error">{error}</p>}

    <div className="dash-top">
      <section aria-labelledby="site-status" className="dash-card dash-status" data-live={profile ? String(live) : undefined}>
        <p className="dash-eyebrow">Site status</p>
        <h2 id="site-status" className="dash-card-title">
          <span className="dash-live-dot" aria-hidden="true" />{profile ? (live ? "Your site is LIVE" : "Your site is OFFLINE") : summary ? "No profile yet" : "Checking…"}
        </h2>
        {profile && <p className="ds-muted text-sm">{live ? "Visitors can see everything you have published." : "Visitors see nothing until you go live."}</p>}
        {summary && !profile && <p className="ds-muted text-sm"><Link className="ds-link" href="/admin/profile">Create your profile</Link> to start.</p>}
        {profile && <div className="dash-card-actions">{live
          ? <BusyButton className="ds-button studio-danger-button" busy={jobs.pending === "go-offline"} busyText="Taking offline…" disabled={jobs.busy} onClick={() => void setLive(false)}>Take site offline</BusyButton>
          : <BusyButton className="ds-button ds-button-primary" busy={jobs.pending === "go-live"} busyText="Going live…" disabled={jobs.busy} onClick={() => void setLive(true)}>Go live</BusyButton>}
          <Link className="ds-link text-sm" href="/admin/appearance">Edit the look</Link></div>}
      </section>

      <section aria-labelledby="profile-strength" className="dash-card dash-strength">
        <p className="dash-eyebrow">Profile strength</p>
        {!strength ? <p className="ds-muted text-sm" role="status">{summary ? "Create your profile to see this." : "Checking…"}</p> : <>
          <div className="dash-strength-row">
            <div className="dash-ring-wrap"><StrengthRing score={strength.score} /><span className="dash-ring-label">{strength.score}%</span></div>
            <h2 id="profile-strength" className="dash-card-title">{strength.score >= 100 ? "Complete" : strength.score >= 70 ? "Strong" : strength.score >= 40 ? "Getting there" : "Just started"}
              <span className="sr-only">, {strength.score} out of 100</span></h2>
          </div>
          {steps.length > 0 ? <><p className="dash-small-heading">Next steps</p><ul className="dash-steps">{steps.map((check) => <li key={check.key}>
            <Circle size={14} aria-hidden="true" /><Link href={check.fix_url}>{check.label}</Link><span className="ds-muted"> +{check.weight}</span>
          </li>)}</ul></> : <p className="ds-muted text-sm">Every check is done.</p>}
          <details className="dash-checklist"><summary>All checks ({strength.checks.filter((check) => check.done).length} of {strength.checks.length} done)</summary>
            <ul>{strength.checks.map((check) => <li key={check.key} data-done={check.done || undefined}>
              {check.done ? <CircleCheck size={14} aria-hidden="true" /> : <Circle size={14} aria-hidden="true" />}
              {check.done ? <span>{check.label}</span> : <Link href={check.fix_url}>{check.label}</Link>}<span className="sr-only">{check.done ? " (done)" : " (to do)"}</span>
            </li>)}</ul></details>
        </>}
      </section>

      <section aria-labelledby="this-week" className="dash-card dash-week">
        <p className="dash-eyebrow">Last 7 days</p>
        <h2 id="this-week" className="sr-only">This week</h2>
        {!summary ? <p className="ds-muted text-sm" role="status">Checking…</p> : <dl className="dash-numbers">
          <div><dt>Page views</dt><dd>{summary.week.views.toLocaleString()}
            {trend && trend.direction !== "flat" && <span className="dash-trend" data-direction={trend.direction}>
              {trend.direction === "up" ? <ArrowUpRight size={14} aria-hidden="true" /> : <ArrowDownRight size={14} aria-hidden="true" />}{trend.text}</span>}</dd></div>
          <div><dt>New messages</dt><dd>{summary.week.messages}</dd></div>
          <div><dt>Unread</dt><dd>{summary.week.unread}</dd></div>
        </dl>}
        <Link className="ds-link text-sm" href="/admin/settings?tab=stats">See site statistics</Link>
      </section>
    </div>

    <section aria-labelledby="needs-attention-title" id="needs-attention" className="dash-section">
      <h2 id="needs-attention-title" className="dash-section-title">Needs attention{attention && attention.items.length > 0 ? ` (${attention.items.length})` : ""}</h2>
      {!attention && !error && <p role="status" className="ds-muted">Checking your content…</p>}
      {attention && attention.items.length === 0 && <p className="dash-card dash-all-good"><CircleCheck size={18} aria-hidden="true" />All good — everything published is visible.</p>}
      {groups.length > 0 && <div className="dash-attention">{groups.map((group) => <div key={group.reason} className="dash-attention-group" data-tone={group.tone}>
        <h3 className="dash-attention-title">{group.tone === "info" ? <Info size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}
          {group.title} <span className="ds-muted text-sm">({attention?.counts[group.reason] ?? group.items.length})</span></h3>
        <ul>{group.items.map((item) => <li key={`${item.kind}-${item.id}-${group.reason}`}>
          <span><span className="font-medium">{item.title || "Untitled"}</span> <span className="ds-muted text-sm">{item.reason_text}</span></span>
          <Link className="ds-link text-sm" href={item.fix_url}>Fix</Link>
        </li>)}</ul>
      </div>)}</div>}
    </section>

    <section aria-labelledby="quick-actions" className="dash-section">
      <h2 id="quick-actions" className="dash-section-title">Quick create</h2>
      <div className="dash-quick">{QUICK_CREATE.map((item) => <Link key={item.label} className="dash-quick-item" href={item.href}>
        <item.icon size={20} aria-hidden="true" /><span>{item.label}</span></Link>)}</div>
    </section>

    {summary && summary.content.length > 0 && <section aria-labelledby="content-overview" className="dash-section">
      <h2 id="content-overview" className="dash-section-title">Your content</h2>
      <ul className="dash-content">{summary.content.map((item) => <li key={item.key}>
        <Link href={item.href} className="dash-content-item">
          <span className="dash-content-count">{item.total}</span>
          <span className="dash-content-label">{item.label}</span>
          <span className="dash-content-meta">{item.published} live{item.total - item.published > 0 ? ` · ${item.total - item.published} not live` : ""}</span>
          <span className="dash-bar" aria-hidden="true"><span style={{ width: `${item.total ? Math.round((item.published / item.total) * 100) : 0}%` }} /></span>
        </Link>
      </li>)}</ul>
    </section>}

    <div className="dash-bottom">
      <section aria-labelledby="latest-inbox" className="dash-card">
        <div className="dash-card-head"><h2 id="latest-inbox" className="dash-section-title">Latest messages</h2><Link className="ds-link text-sm" href="/admin/inbox">Open inbox<ArrowRight size={14} aria-hidden="true" className="ml-1 inline" /></Link></div>
        {messages.length === 0 ? <p className="ds-muted">No messages yet.</p> : <ul className="dash-list">{messages.map((item) => <li key={item.id}>
          {item.status === "unread" && <span className="dash-unread" aria-hidden="true" />}
          <Link className="ds-link" href="/admin/inbox">{item.subject}</Link> <span className="ds-muted text-sm">· {item.enquiry_type.replaceAll("_", " ")} · {item.status}</span>
        </li>)}</ul>}
      </section>

      <section aria-labelledby="recent-edits" className="dash-card">
        <h2 id="recent-edits" className="dash-section-title">Recently edited</h2>
        {audit.length === 0 ? <p className="ds-muted">Nothing edited in the last 30 days.</p> : <ul className="dash-list text-sm">{audit.map((row) => <li key={row.id}>
          {describeAction(row.action)} <span className="ds-muted">{row.object_type} {row.object_id} · {row.actor_username} · {row.timestamp ? new Date(row.timestamp).toLocaleString() : ""}</span>
        </li>)}</ul>}
      </section>
    </div>
  </div>;
}
