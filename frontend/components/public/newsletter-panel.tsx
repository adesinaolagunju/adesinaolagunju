import Link from "next/link";
import { Suspense } from "react";
import { newsletterAvailable, newsletterPrivacyUrl } from "@/lib/newsletter";
import { NewsletterForm } from "./newsletter";

async function NewsletterPanelContent({ id, heading, description, compact }: {
  id: string; heading: string; description: string; compact: boolean;
}) {
  if (!await newsletterAvailable()) return null;
  const privacyUrl = newsletterPrivacyUrl();
  if (!privacyUrl) return null;
  return <section className={`news-public-panel${compact ? " news-public-panel--compact" : ""}`} aria-labelledby={`${id}-heading`}>
    <div className="news-public-panel-copy">
      <p className="news-eyebrow">Newsletter</p>
      <h2 id={`${id}-heading`}>{heading}</h2>
      <p className="ds-muted">{description}</p>
      <Link className="ds-link" href="/newsletter">Learn more about the newsletter →</Link>
    </div>
    <NewsletterForm privacyUrl={privacyUrl} compact={compact} />
  </section>;
}

/** Server-rendered gate: no form or newsletter link appears until configuration passes. */
export function NewsletterSubscribePanel({ id, heading, description, compact = false }: {
  id: string; heading: string; description: string; compact?: boolean;
}) {
  return <Suspense fallback={null}>
    <NewsletterPanelContent id={id} heading={heading} description={description} compact={compact} />
  </Suspense>;
}
