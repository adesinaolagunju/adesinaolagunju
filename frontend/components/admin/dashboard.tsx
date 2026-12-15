"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useConfirm } from "@/components/admin/ui/confirm";
import { StatusChip } from "@/components/admin/status-chip";
import { useStudioToast } from "@/components/admin/studio-shell";
import { BusyButton, useBusyAction } from "@/components/admin/ui/busy-button";
import { studioRequest, StudioError } from "@/lib/studio-client";

type Attention = { kind: string; id: number | null; title: string; reason_code: string; reason_text: string; fix_url: string };
type AttentionData = { items: Attention[]; counts: Record<string, number> };
type ProfileSummary = { id: number; display_name: string; status: string; revision: number };
type Message = { id: number; subject: string; enquiry_type: string; status: string; created_at: string };
/** The audit endpoint returns { results: [{ id, actor_username, action, object_type, object_id, timestamp }] }. */
type AuditRow = { id: string; actor_username: string; action: string; object_type: string; object_id: string; timestamp: string };

/** "profile.updated" -> "Profile updated". */
function describeAction(action: string): string {
  const words = action.replace(/[._]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Edited";
}

const GROUP_TITLE: Record<string, string> = {
  site_offline: "Your site is offline",
  scheduled: "Scheduled",
  private_media_in_use: "Private images in use",
  missing_excerpt: "Missing excerpts",
  missing_meta_description: "Missing meta descriptions",
  missing_cover: "Missing cover images",
  hidden_credential_link: "Hidden credential links",
  contact_delivery_failed: "Contact notifications that failed",
};

/** The owner's home screen: site status, what needs attention, quick actions, inbox and recent edits. */
export function Dashboard() {
  const confirm = useConfirm();
  const toast = useStudioToast();
  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [attention, setAttention] = useState<AttentionData | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [error, setError] = useState("");
  const jobs = useBusyAction();

  const load = useCallback(async () => {
    setError("");
    const [profiles, attentionData, inbox, log] = await Promise.allSettled([
      studioRequest<{ results: ProfileSummary[] }>("/api/studio/profiles"),
      studioRequest<AttentionData>("/api/studio/attention"),
      studioRequest<{ results: Message[] }>("/api/studio/contact-messages"),
      studioRequest<{ results?: AuditRow[] }>("/api/studio/audit?days=30"),
    ]);
    if (profiles.status === "fulfilled") setProfile(profiles.value.results[0] ?? null);
    if (attentionData.status === "fulfilled") setAttention(attentionData.value);
    else setError("Unable to load what needs attention. Check your connection and retry.");
    if (inbox.status === "fulfilled") setMessages(inbox.value.results.slice(0, 3));
    if (log.status === "fulfilled") setAudit((log.value.results ?? []).slice(0, 5));
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  async function setLive(live: boolean) {
    if (!profile) return;
    const ok = await confirm(live
      ? { title: "Go live?", description: "Your public site becomes visible now. Pages update immediately.", confirmLabel: "Go live" }
      : { title: "Take the site offline?", description: "Nothing on your public site will be visible until you go live again. Pages stop showing your content.", confirmLabel: "Take site offline", destructive: true });
    if (!ok) return;
    await jobs.run(live ? "go-live" : "go-offline", async () => {
      try {
        const updated = await studioRequest<ProfileSummary>(`/api/studio/profiles/${profile.id}`, "PATCH", {
          status: live ? "published" : "draft", ...(live ? { publish_at: new Date().toISOString() } : {}),
          expected_revision: profile.revision,
        });
        setProfile(updated);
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
  const groups = attention ? Object.keys(GROUP_TITLE).filter((reason) => attention.items.some((item) => item.reason_code === reason)) : [];

  return <div className="grid gap-8">
    <header><h1 className="text-3xl font-semibold">Dashboard</h1><p className="ds-muted mt-2">What is live, what needs you, and where to go next.</p></header>
    {error && <p role="alert" className="ds-card">{error}</p>}

    <section aria-labelledby="site-status" className="ds-card flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 id="site-status" className="text-xl font-semibold">{profile ? (live ? "Your site is LIVE" : "Your site is OFFLINE") : "No profile yet"}</h2>
        {profile && <p className="ds-muted mt-1 text-sm">{profile.display_name} · <StatusChip status={profile.status} /></p>}
        {!profile && <p className="ds-muted mt-1 text-sm"><Link className="ds-link" href="/admin/profile">Create your profile</Link> to start.</p>}
      </div>
      {profile && (live
        ? <BusyButton className="ds-button studio-danger-button" busy={jobs.pending === "go-offline"} busyText="Taking offline…" disabled={jobs.busy} onClick={() => void setLive(false)}>Take site offline</BusyButton>
        : <BusyButton className="ds-button ds-button-primary" busy={jobs.pending === "go-live"} busyText="Going live…" disabled={jobs.busy} onClick={() => void setLive(true)}>Go live</BusyButton>)}
    </section>

    <section aria-labelledby="needs-attention" className="grid gap-4">
      <h2 id="needs-attention" className="text-xl font-semibold">Needs attention</h2>
      {!attention && !error && <p role="status" className="ds-muted">Checking your content…</p>}
      {attention && attention.items.length === 0 && <p className="ds-card">All good — everything published is visible.</p>}
      {groups.map((reason) => <div key={reason} className="ds-card grid gap-2">
        <h3 className="font-semibold">{GROUP_TITLE[reason]} <span className="ds-muted text-sm">({attention?.counts[reason] ?? 0})</span></h3>
        <ul className="grid gap-2">{attention?.items.filter((item) => item.reason_code === reason).map((item) => <li key={`${item.kind}-${item.id}-${reason}`} className="flex flex-wrap items-center justify-between gap-3">
          <span><span className="font-medium">{item.title || "Untitled"}</span> <span className="ds-muted text-sm">{item.reason_text}</span></span>
          <Link className="ds-link text-sm" href={item.fix_url}>Fix</Link>
        </li>)}</ul>
      </div>)}
    </section>

    <section aria-labelledby="quick-actions" className="grid gap-3">
      <h2 id="quick-actions" className="text-xl font-semibold">Quick actions</h2>
      <div className="flex flex-wrap gap-3">
        <Link className="ds-button ds-button-primary" href="/admin/insights/new">New article</Link>
        <Link className="ds-button ds-button-secondary" href="/admin/media">Upload photos</Link>
        <Link className="ds-button ds-button-secondary" href="/admin/work">New case study</Link>
      </div>
    </section>

    <section aria-labelledby="latest-inbox" className="grid gap-3">
      <h2 id="latest-inbox" className="text-xl font-semibold">Latest messages</h2>
      {messages.length === 0 ? <p className="ds-muted">No messages yet.</p> : <ul className="grid gap-2">{messages.map((item) => <li key={item.id} className="ds-card">
        <Link className="ds-link" href="/admin/inbox">{item.subject}</Link> <span className="ds-muted text-sm">· {item.enquiry_type.replaceAll("_", " ")} · {item.status}</span>
      </li>)}</ul>}
    </section>

    <section aria-labelledby="recent-edits" className="grid gap-3">
      <h2 id="recent-edits" className="text-xl font-semibold">Recently edited</h2>
      {audit.length === 0 ? <p className="ds-muted">Nothing edited in the last 30 days.</p> : <ul className="grid gap-1 text-sm">{audit.map((row) => <li key={row.id}>
        {describeAction(row.action)} <span className="ds-muted">{row.object_type} {row.object_id} · {row.actor_username} · {row.timestamp ? new Date(row.timestamp).toLocaleString() : ""}</span>
      </li>)}</ul>}
    </section>
  </div>;
}
