"use client";

import Link from "next/link";
import { EmptyState, ErrorBanner, LoadingState, StatusPill, useNewsletterFetch, WorkspaceHeader } from "./newsletter-shared";

type Config = {
  subscription_available: boolean; campaigns_available: boolean; outbox_available: boolean;
  test_send_available: boolean; provider_key_present: boolean; sender_configured: boolean;
  privacy_configured: boolean; errors: string[]; instructions: string[]; warnings: string[];
};

function BooleanRow({ label, value, detail }: { label: string; value: boolean; detail: string }) {
  return <li><div><strong>{label}</strong><p className="ds-muted">{detail}</p></div><StatusPill value={value ? "available" : "disabled"} /></li>;
}

export function NewsletterSettings() {
  const config = useNewsletterFetch<Config>("/api/studio/newsletter-config");
  const data = config.data;
  return <div className="news-workspace-page">
    <WorkspaceHeader eyebrow="Newsletter workspace" title="Settings"
      description="Operational readiness only. Credentials and addresses are configured on the server and are never shown here." />
    {config.error && <ErrorBanner>{config.error}</ErrorBanner>}
    {config.loading && <LoadingState label="Loading configuration status" />}
    {data && <div className="news-settings-grid">
      <section className="ds-card" aria-labelledby="news-availability-heading">
        <h2 id="news-availability-heading">Availability</h2>
        <ul className="news-boolean-list">
          <BooleanRow label="Public subscription" value={data.subscription_available}
            detail="The public form appears only after full configuration validation passes." />
          <BooleanRow label="Campaign delivery" value={data.campaigns_available}
            detail="Campaign activation is blocked until configured and explicitly enabled." />
          <BooleanRow label="Test sending" value={data.test_send_available}
            detail="Requires campaign delivery plus an approved test-recipient list." />
          <BooleanRow label="Transactional outbox" value={data.outbox_available}
            detail="Confirmation, replacement and welcome messages use the bounded queue." />
        </ul>
      </section>
      <section className="ds-card" aria-labelledby="news-readiness-heading">
        <h2 id="news-readiness-heading">Configuration checks</h2>
        <ul className="news-boolean-list">
          <BooleanRow label="Provider credential" value={data.provider_key_present}
            detail="Presence is reported only. The value is never displayed or editable here." />
          <BooleanRow label="Sender identity" value={data.sender_configured}
            detail="Approved sender name, verified from address and mailing address are required." />
          <BooleanRow label="Privacy details" value={data.privacy_configured}
            detail="Approved HTTPS privacy URL and policy version are required." />
        </ul>
        {data.errors.length > 0 && <p className="ds-muted">Reason codes: {data.errors.join(", ")}</p>}
      </section>
      <section className="ds-card news-span-two" aria-labelledby="news-setup-heading">
        <h2 id="news-setup-heading">Server setup instructions</h2>
        <p className="ds-muted">These values are read from the deployment environment. There are no editable fields in the Studio; an operator must set them on the server.</p>
        {data.instructions.length ? <ol className="news-instructions">{data.instructions.map((line) => <li key={line}>{line}</li>)}</ol>
          : <EmptyState>All validated configuration requirements are present.</EmptyState>}
        <p className="ds-muted">After changing environment settings, run the privacy-safe configuration check from the backend environment before using the workspace.</p>
      </section>
      <section className="ds-card news-span-two" aria-labelledby="news-warnings-heading">
        <h2 id="news-warnings-heading">Operational warnings</h2>
        {data.warnings.length ? <ul className="news-warning-list">{data.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
          : <EmptyState>No operational warnings reported.</EmptyState>}
        <div className="news-actions"><Link className="ds-button ds-button-secondary" href="/admin/newsletter/delivery-reports">Review delivery reports</Link>
          <Link className="ds-button ds-button-secondary" href="/admin/newsletter/suppression">Review suppression list</Link></div>
      </section>
    </div>}
  </div>;
}
