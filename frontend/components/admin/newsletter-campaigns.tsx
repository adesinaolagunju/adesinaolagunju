"use client";

import Link from "next/link";
import { useState } from "react";
import { ConfirmDialog, DetailDrawer, EmptyState, ErrorBanner, formatDate, LoadingState, ProgressMeter,
  StatusPill, useNewsletterFetch, WorkspaceHeader } from "./newsletter-shared";
import { studioRequest } from "@/lib/studio-client";

type Campaign = {
  id: number; title: string; subject: string; preview_text: string; body: string; status: string;
  revision: number; updated_at: string; recipient_count: number; deliveries: Record<string, number>;
};
type Preview = {
  preview: { subject: string; html: string; text: string }; title: string; preview_text: string;
  sender: string; configured: boolean; recipient_count: number; status: string;
  deliveries: Record<string, number>;
};
type Action = "duplicate" | "archive" | "delete" | "pause" | "resume" | "cancel";
type Pending = { campaign: Campaign; action: Action };

const ACTION_COPY: Record<Action, { title: string; description: string; label: string; destructive: boolean }> = {
  duplicate: { title: "Duplicate this campaign?", description: "A new draft copy is created with the same content and no delivery history.", label: "Duplicate campaign", destructive: false },
  archive: { title: "Archive this draft?", description: "Archived drafts cannot be edited or sent.", label: "Archive draft", destructive: true },
  delete: { title: "Delete this draft?", description: "This is only available for an eligible draft with no snapshot or delivery history.", label: "Delete draft", destructive: true },
  pause: { title: "Pause this campaign?", description: "Outstanding deliveries stop being claimed until you resume or cancel.", label: "Pause campaign", destructive: true },
  resume: { title: "Resume this campaign?", description: "Pending deliveries become eligible for bounded processing again.", label: "Resume campaign", destructive: false },
  cancel: { title: "Cancel outstanding deliveries?", description: "Undelivered messages are cancelled. Messages already accepted by the provider are not recalled.", label: "Cancel outstanding", destructive: true },
};

export function NewsletterCampaigns() {
  const list = useNewsletterFetch<{ results: Campaign[] }>("/api/studio/newsletter-campaigns");
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const preview = useNewsletterFetch<Preview>(previewId ? `/api/studio/newsletter-campaigns/${previewId}?view=preview` : null);
  async function runAction() {
    if (!pending) return false;
    setBusy(true);
    try {
      if (pending.action === "delete") {
        await studioRequest(`/api/studio/newsletter-campaigns/${pending.campaign.id}`, "DELETE", { confirm: true });
      } else {
        await studioRequest(`/api/studio/newsletter-campaigns/${pending.campaign.id}`, "POST",
          { action: pending.action, confirm: true });
      }
      setMessage(`${pending.action} completed.`);
      list.reload();
      if (pending.action === "delete") setPreviewId(null);
      return true;
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Campaign action failed.");
      return false;
    } finally { setBusy(false); }
  }
  return <div className="news-workspace-page">
    <WorkspaceHeader eyebrow="Newsletter workspace" title="Campaigns"
      description="Draft, prepare and control newsletter editions. Delivery states come from the campaign worker."
      actions={<Link className="ds-button ds-button-primary" href="/admin/newsletter/campaigns/new">Create campaign</Link>} />
    {list.error && <ErrorBanner>{list.error}</ErrorBanner>}
    {message && <p className="news-notice" role="status">{message}</p>}
    {list.loading && <LoadingState label="Loading campaigns" />}
    {list.data && !list.data.results.length && <EmptyState>No campaigns yet. Create the first edition to start preparing an email.</EmptyState>}
    {list.data && !!list.data.results.length && <ul className="news-campaign-grid">
      {list.data.results.map((campaign) => {
        const accepted = campaign.deliveries.accepted ?? 0;
        return <li className="ds-card news-campaign-card" key={campaign.id}>
          <div className="news-campaign-head"><div><p className="news-eyebrow">{campaign.title || "Untitled edition"}</p>
            <h2>{campaign.subject}</h2></div><StatusPill value={campaign.status} /></div>
          {campaign.preview_text && <p className="ds-muted">{campaign.preview_text}</p>}
          <dl className="news-mini-stats"><div><dt>Recipients</dt><dd>{campaign.recipient_count}</dd></div>
            <div><dt>Last modified</dt><dd>{formatDate(campaign.updated_at, true)}</dd></div>
            <div><dt>Revision</dt><dd>{campaign.revision}</dd></div></dl>
          <div><span className="news-stat-label">Provider acceptance progress</span>
            <ProgressMeter accepted={accepted} total={campaign.recipient_count} label={`${campaign.subject} provider acceptance`} /></div>
          <div className="news-actions">
            {campaign.status === "draft" && <Link className="ds-button ds-button-primary news-small-button" href={`/admin/newsletter/campaigns/${campaign.id}`}>Edit</Link>}
            {["sending", "paused", "sent", "completed", "archived", "cancelled"].includes(campaign.status) &&
              <button type="button" className="ds-button ds-button-secondary news-small-button" onClick={() => { setMessage(""); setPreviewId(campaign.id); }}>Preview</button>}
            <button type="button" className="ds-button ds-button-secondary news-small-button"
              onClick={() => setPending({ campaign, action: "duplicate" })}>Duplicate</button>
            {campaign.status === "draft" && <>
              <button type="button" className="ds-button ds-button-secondary news-small-button"
                onClick={() => setPending({ campaign, action: "archive" })}>Archive</button>
              <button type="button" className="ds-button ds-button-secondary news-small-button"
                onClick={() => setPending({ campaign, action: "delete" })}>Delete</button></>}
            {campaign.status === "sending" && <button type="button" className="ds-button ds-button-secondary news-small-button"
              onClick={() => setPending({ campaign, action: "pause" })}>Pause</button>}
            {campaign.status === "paused" && <button type="button" className="ds-button ds-button-secondary news-small-button"
              onClick={() => setPending({ campaign, action: "resume" })}>Resume</button>}
            {["sending", "paused"].includes(campaign.status) && <button type="button" className="ds-button ds-button-secondary news-small-button"
              onClick={() => setPending({ campaign, action: "cancel" })}>Cancel outstanding</button>}
          </div>
        </li>;
      })}
    </ul>}
    <DetailDrawer open={previewId !== null} title={preview.data?.title || preview.data?.preview.subject || "Campaign preview"}
      onClose={() => setPreviewId(null)}>
      {preview.loading && <LoadingState label="Loading preview" />}
      {preview.error && <ErrorBanner>{preview.error}</ErrorBanner>}
      {preview.data && <div className="news-detail-grid">
        <div><h3>Preparation</h3><dl className="news-detail-list">
          <dt>Subject</dt><dd>{preview.data.preview.subject}</dd>
          <dt>Sender</dt><dd>{preview.data.sender || "Not configured"}</dd>
          <dt>Preview text</dt><dd>{preview.data.preview_text || "None"}</dd>
          <dt>Eligible recipients</dt><dd>{preview.data.recipient_count}</dd>
          <dt>Status</dt><dd><StatusPill value={preview.data.status} /></dd>
        </dl>
          {!preview.data.configured && <p className="news-notice news-notice--warning" role="note">Campaign sending is unavailable until configuration is complete.</p>}
          <h4>Delivery states</h4><ul className="news-key-list">{Object.entries(preview.data.deliveries).map(([state, count]) =>
            <li key={state}><StatusPill value={state} /><span>{count}</span></li>)}</ul>
          {preview.data.status === "draft" && <Link className="ds-button ds-button-primary" href={`/admin/newsletter/campaigns/${previewId}`}>Open campaign editor</Link>}
        </div>
        <div><h3>Rendered email</h3><iframe title="Newsletter email preview" sandbox="" srcDoc={preview.data.preview.html}
          className="news-preview-frame" /><h4>Plain text</h4><pre className="news-text-preview">{preview.data.preview.text}</pre></div>
      </div>}
    </DetailDrawer>
    <ConfirmDialog open={pending !== null} title={pending ? ACTION_COPY[pending.action].title : ""}
      description={pending ? ACTION_COPY[pending.action].description : ""}
      confirmLabel={pending ? ACTION_COPY[pending.action].label : "Confirm"}
      destructive={pending ? ACTION_COPY[pending.action].destructive : false} busy={busy}
      onConfirm={runAction} onClose={() => setPending(null)} />
  </div>;
}
