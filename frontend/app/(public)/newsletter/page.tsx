import type { Metadata } from "next";
import { NewsletterReplacement } from "@/components/public/newsletter";
import { NewsletterSubscribePanel } from "@/components/public/newsletter-panel";
import { newsletterAvailable } from "@/lib/newsletter";

export const instant = false;

export const metadata: Metadata = { title: "Newsletter", robots: { index: false, follow: false } };

export default async function NewsletterPage() {
  const available = await newsletterAvailable();
  return <main id="main-content" tabIndex={-1} className="ds-container contact-page">
    <p className="news-eyebrow">The newsletter</p>
    <h1 className="text-4xl font-semibold">Letters with a longer shelf life</h1>
    <p className="ds-muted mt-4">Explore writing on technology, African history, Pan-Africanism, entrepreneurship and leadership.</p>
    {available ? <>
      <NewsletterSubscribePanel id="newsletter-landing" heading="Subscribe"
        description="Subscribe to receive intellectual publications and updates. You can unsubscribe at any time." />
      <NewsletterReplacement />
    </> : <p className="ds-muted mt-3">Newsletter subscriptions are not currently available.</p>}
  </main>;
}
