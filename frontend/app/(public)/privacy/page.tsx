import { canonical } from "@/lib/seo";
import type { Metadata } from "next";
import { getPrivacySnapshot } from "@/lib/public-privacy";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";

export const instant = false;

export const metadata: Metadata = {
  alternates: { canonical: canonical("/privacy") },
  title: "Privacy",
  description: "How this site handles analytics, contact messages and administrative records, as configured by its owner.",
  robots: { index: true, follow: true },
};

export default async function PrivacyPage() {
  const result = await readPublicOrUnavailable(getPrivacySnapshot());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const policy = result.data;
  return <main id="main-content" className="ds-container py-16">
    <header className="max-w-3xl"><p className="ds-muted">Transparency</p>
      <h1 className="mt-2">Privacy policy</h1>
      <p className="ds-muted mt-4">This page describes the processing that is actually configured for this site.</p>
    </header>
    <div className="privacy-body mt-10">
      <section className="privacy-section"><h2>First-party analytics</h2>
        <p className="ds-muted mt-3 text-sm">Aggregate page counts are {policy.collection_active ? "enabled" : "disabled"}. Stored data is limited to the calendar day, an allowlisted public path, an event type and a count. Raw IP addresses, user-agent strings, cookies, device fingerprints and request bodies are not stored.</p>
        <p className="ds-muted mt-3 text-sm">Known automated clients are filtered before counting. Aggregate rows are retained for {policy.analytics_retention_days} days and removed only by an explicit maintenance command.</p>
      </section>
      <section className="privacy-section"><h2>External services</h2>
        <p className="ds-muted mt-3 text-sm">External analytics are {policy.external_analytics_enabled ? "enabled" : "disabled"}. No third-party analytics provider is integrated in this deployment.</p>
      </section>
      <section className="privacy-section"><h2>Administrative audit</h2>
        <p className="ds-muted mt-3 text-sm">Administrative mutations record the acting account, action, object, timestamp and an outcome code only. Request bodies and credentials are not part of the record. Audit records are retained for {policy.audit_retention_days} days and removed only by an explicit maintenance command.</p>
      </section>
      <section className="privacy-section"><h2>Records and boundaries</h2>
        <ul className="ds-muted mt-3 list-disc space-y-2 pl-5 text-sm"><li>Categories processed: {policy.data_categories.join(", ")}.</li><li>Not collected: {policy.not_collected.join(", ")}.</li><li>Public pages and APIs remain separate from authenticated Studio and preview responses.</li></ul>
        <p className="ds-muted mt-3 text-sm">Configuration last updated {policy.updated_at.slice(0, 10)}.</p>
      </section>
    </div>
  </main>;
}
