"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ConfirmDialog, EmptyState, ErrorBanner, formatDate, LoadingState, StatusPill,
  useNewsletterFetch, WorkspaceHeader } from "./newsletter-shared";
import { MediaLibrary } from "@/components/admin/media-library";
import { RichTextEditor } from "@/components/admin/rich-text-editor";
import { documentPlainText, emptyDocument, type TiptapDocument } from "@/lib/writing";
import { studioRequest } from "@/lib/studio-client";

type Campaign = {
  id: number; title: string; subject: string; preview_text: string; body: string; status: string;
  rich_body: TiptapDocument | null; cover_asset_id: number | null; cover_alt: string;
  revision: number; updated_at: string; recipient_count: number; deliveries: Record<string, number>;
};
type Preview = {
  preview: { subject: string; html: string; text: string }; title: string; preview_text: string;
  sender: string; configured: boolean; recipient_count: number; status: string;
  deliveries: Record<string, number>;
};
type Config = {
  subscription_available: boolean; campaigns_available: boolean; test_send_available: boolean;
  errors: string[]; instructions: string[]; warnings: string[];
};
type Pending = "test" | "activate" | "delete";

export function NewsletterCampaignEditor({ id }: { id?: number }) {
  const router = useRouter();
  const [campaignId, setCampaignId] = useState<number | null>(id ?? null);
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [previewText, setPreviewText] = useState("");
  const [body, setBody] = useState<TiptapDocument>(emptyDocument());
  const [coverId, setCoverId] = useState<number | null>(null);
  const [coverAlt, setCoverAlt] = useState("");
  const [revision, setRevision] = useState(1);
  const [status, setStatus] = useState("draft");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [testRecipient, setTestRecipient] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const initialized = useRef<number | null>(null);
  const saveLock = useRef(false);
  const editVersion = useRef(0);
  const detail = useNewsletterFetch<Campaign>(id ? `/api/studio/newsletter-campaigns/${id}` : null);
  const config = useNewsletterFetch<Config>("/api/studio/newsletter-config");
  const preview = useNewsletterFetch<Preview>(campaignId ? `/api/studio/newsletter-campaigns/${campaignId}?view=preview` : null);

  useEffect(() => {
    if (!id || !detail.data || initialized.current === id) return;
    initialized.current = id;
    const campaign = detail.data;
    setTitle(campaign.title); setSubject(campaign.subject); setPreviewText(campaign.preview_text);
    setBody(campaign.rich_body ?? { type: "doc", content: campaign.body.split("\n").map((line) =>
      ({ type: "paragraph", content: line ? [{ type: "text", text: line }] : [] })) });
    setCoverId(campaign.cover_asset_id); setCoverAlt(campaign.cover_alt);
    setRevision(campaign.revision); setStatus(campaign.status); setDirty(false);
    setEditorKey((value) => value + 1);
  }, [id, detail.data]);

  const markDirty = () => { editVersion.current += 1; setSaveFailed(false); setDirty(true); };

  async function persist() {
    if (saveLock.current || status !== "draft") return;
    saveLock.current = true;
    setSaving(true);
    const version = editVersion.current;
    try {
      const result = await studioRequest<{ id: number; revision: number; status: string }>(
        campaignId ? `/api/studio/newsletter-campaigns/${campaignId}` : "/api/studio/newsletter-campaigns",
        campaignId ? "PATCH" : "POST",
        { title, subject, preview_text: previewText, body: documentPlainText(body), rich_body: body,
          cover_asset_id: coverId, cover_alt: coverAlt, ...(campaignId ? { expected_revision: revision } : {}) });
      setCampaignId(result.id); setRevision(result.revision); setStatus(result.status);
      if (editVersion.current === version) { setDirty(false); setMessage("Campaign saved."); }
      else setMessage("Saved, but newer edits are still unsaved.");
      if (!id) router.replace(`/admin/newsletter/campaigns/${result.id}`);
      preview.reload();
      return true;
    } catch (caught) {
      setSaveFailed(true);
      setMessage(caught instanceof Error ? caught.message : "Unable to save this campaign.");
      return false;
    } finally { saveLock.current = false; setSaving(false); }
  }

  useEffect(() => {
    if (!campaignId || !dirty || saving || saveFailed || status !== "draft" || !subject.trim() || !documentPlainText(body).trim()) return;
    const timer = window.setTimeout(() => { void persist(); }, 2000);
    return () => window.clearTimeout(timer);
  });

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void persist(); }

  async function runAction() {
    if (!pending || !campaignId) return false;
    setBusy(true);
    try {
      if (pending === "test") {
        const result = await studioRequest<{ state: string }>(`/api/studio/newsletter-campaigns/${campaignId}`,
          "POST", { action: "test", recipient: testRecipient, confirm: true });
        setMessage(`Test delivery state: ${result.state}.`);
      } else if (pending === "activate") {
        const count = preview.data?.recipient_count ?? 0;
        await studioRequest(`/api/studio/newsletter-campaigns/${campaignId}`, "POST",
          { action: "activate", recipient_count: count, confirm: true });
        setStatus("sending");
        setMessage(`Campaign queued for ${count} eligible recipients.`);
      } else {
        await studioRequest(`/api/studio/newsletter-campaigns/${campaignId}`, "DELETE", { confirm: true });
        router.push("/admin/newsletter/campaigns");
        return true;
      }
      detail.reload(); preview.reload();
      return true;
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Campaign action failed.");
      return false;
    } finally { setBusy(false); }
  }

  const readOnly = status !== "draft";
  const confirmation = pending === "test"
    ? { title: "Send a test email?", description: `A test message will be sent to the approved recipient ${testRecipient || "(not set)"}.`, label: "Send test email", destructive: false }
    : pending === "activate"
      ? { title: "Activate this campaign?", description: `Queue the current snapshot for ${preview.data?.recipient_count ?? 0} eligible recipients. This cannot be undone; already accepted messages cannot be recalled.`, label: "Activate campaign", destructive: true }
      : { title: "Delete this draft?", description: "An eligible draft with no snapshot or delivery history will be permanently removed.", label: "Delete draft", destructive: true };

  return <div className="news-workspace-page">
    <WorkspaceHeader eyebrow="Newsletter workspace" title={id ? "Campaign editor" : "New campaign"}
      description="Prepare the edition, inspect the rendered email and confirm every delivery action explicitly."
      actions={<Link className="ds-button ds-button-secondary" href="/admin/newsletter/campaigns">Back to campaigns</Link>} />
    {id && detail.loading && <LoadingState label="Loading campaign" />}
    {(detail.error || config.error || preview.error) && <ErrorBanner>{detail.error || config.error || preview.error}</ErrorBanner>}
    {message && <p className="news-notice" role="status">{message}</p>}
    {id && !detail.data && !detail.loading && <EmptyState>This campaign is not available.</EmptyState>}
    {(!id || detail.data) && <div className="news-editor-layout">
      <section className="ds-card news-editor-form" aria-labelledby="news-editor-heading">
        <div className="news-section-head"><h2 id="news-editor-heading">Content</h2><StatusPill value={status} /></div>
        {readOnly && <p className="news-notice news-notice--warning" role="note">This campaign is {status}. Its content is locked; use the delivery actions or duplicate it to prepare a new edition.</p>}
        <form onSubmit={submit} className="news-form-stack">
          <label className="ds-label">Internal title<input className="ds-input" value={title} maxLength={180} disabled={readOnly}
            onChange={(event) => { setTitle(event.target.value); markDirty(); }} /></label>
          <label className="ds-label">Email subject<input className="ds-input" value={subject} maxLength={180} required disabled={readOnly}
            onChange={(event) => { setSubject(event.target.value); markDirty(); }} /></label>
          <label className="ds-label">Preview text<input className="ds-input" value={previewText} maxLength={250} disabled={readOnly}
            onChange={(event) => { setPreviewText(event.target.value); markDirty(); }} /></label>
          <MediaLibrary label="Select cover image" dialogId="newsletter-editor-cover-library" onSelect={(asset) => {
            if (readOnly) return;
            setCoverId(asset.id); setCoverAlt(asset.alt); markDirty();
          }} />
          {coverId && <div className="news-cover-summary"><p>Selected cover asset: {coverId}</p>
            {!readOnly && <><label className="ds-label">Cover alternative text<input className="ds-input" maxLength={200} value={coverAlt}
              onChange={(event) => { setCoverAlt(event.target.value); markDirty(); }} /></label>
              <button type="button" className="ds-button ds-button-secondary news-small-button"
                onClick={() => { setCoverId(null); setCoverAlt(""); markDirty(); }}>Remove cover</button></>}</div>}
          <RichTextEditor newsletter value={body} resetKey={editorKey} autosave={saving ? "saving" : dirty ? "dirty" : "saved"}
            onChange={(value) => { setBody(value); markDirty(); }} onError={setMessage} />
          <div className="news-form-footer">
            <span className="ds-muted" role="status">{saving ? "Saving…" : dirty ? "Unsaved changes" : `Revision ${revision}${detail.data?.updated_at ? ` · ${formatDate(detail.data.updated_at, true)}` : ""}`}</span>
            <button className="ds-button ds-button-primary" disabled={saving || readOnly}>{campaignId ? "Save changes" : "Save draft"}</button>
          </div>
        </form>
        {campaignId && status === "draft" && <button type="button" className="ds-button news-button-danger news-editor-delete"
          onClick={() => setPending("delete")}>Delete draft</button>}
      </section>
      <aside className="ds-card news-editor-aside" aria-labelledby="news-preparation-heading">
        <div className="news-section-head"><h2 id="news-preparation-heading">Preparation and delivery</h2>
          <button type="button" className="ds-button ds-button-secondary news-small-button" disabled={!campaignId}
            onClick={() => preview.reload()}>Refresh</button></div>
        {config.loading && <LoadingState label="Loading configuration status" />}
        {config.data && <div className="news-config-summary">
          <p><StatusPill value={config.data.campaigns_available ? "available" : "disabled"} /> Campaign delivery {config.data.campaigns_available ? "available" : "unavailable"}</p>
          <p><StatusPill value={config.data.test_send_available ? "available" : "disabled"} /> Test sending {config.data.test_send_available ? "available" : "unavailable"}</p>
          {config.data.instructions.length > 0 && <ul className="news-warning-list">{config.data.instructions.map((line) => <li key={line}>{line}</li>)}</ul>}
        </div>}
        {!campaignId && <EmptyState>Save the draft to prepare a preview.</EmptyState>}
        {campaignId && preview.loading && <LoadingState label="Preparing preview" />}
        {campaignId && preview.data && <div className="news-preview-panel">
          <dl className="news-detail-list"><dt>Subject</dt><dd>{preview.data.preview.subject}</dd>
            <dt>Sender</dt><dd>{preview.data.sender || "Not configured"}</dd>
            <dt>Eligible recipients</dt><dd>{preview.data.recipient_count}</dd>
            <dt>Status</dt><dd><StatusPill value={preview.data.status} /></dd></dl>
          <ul className="news-key-list">{Object.entries(preview.data.deliveries).map(([state, count]) =>
            <li key={state}><StatusPill value={state} /><span>{count}</span></li>)}</ul>
          <h3>Email preview</h3>
          <iframe title="Desktop newsletter preview" sandbox="" srcDoc={preview.data.preview.html} className="news-preview-frame" />
          <details className="news-preview-details"><summary>Plain text and mobile width</summary>
            <iframe title="Mobile newsletter preview" sandbox="" srcDoc={preview.data.preview.html} className="news-preview-frame news-preview-frame--mobile" />
            <pre className="news-text-preview">{preview.data.preview.text}</pre></details>
          <label className="ds-label">Approved test recipient<input type="email" className="ds-input" maxLength={254}
            value={testRecipient} onChange={(event) => setTestRecipient(event.target.value)} /></label>
          <div className="news-actions">
            <button type="button" className="ds-button ds-button-secondary" disabled={!config.data?.test_send_available || !testRecipient}
              onClick={() => setPending("test")}>Send test email</button>
            {status === "draft" && <button type="button" className="ds-button ds-button-primary"
              disabled={!config.data?.campaigns_available || !preview.data.recipient_count || dirty}
              onClick={() => setPending("activate")}>Confirm and activate</button>}
            <Link className="ds-button ds-button-secondary" href="/admin/newsletter/delivery-reports">Delivery reports</Link>
          </div>
          {dirty && <p className="ds-muted">Save changes before activating this campaign.</p>}
        </div>}
      </aside>
    </div>}
    <ConfirmDialog open={pending !== null} title={confirmation.title} description={confirmation.description}
      confirmLabel={confirmation.label} destructive={confirmation.destructive} busy={busy}
      onConfirm={runAction} onClose={() => setPending(null)} />
  </div>;
}
