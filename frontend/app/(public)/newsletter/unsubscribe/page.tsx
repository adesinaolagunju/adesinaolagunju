import type { Metadata } from "next";
import { NewsletterReplacement, NewsletterTokenAction } from "@/components/public/newsletter";
import { newsletterAvailable } from "@/lib/newsletter";

export const instant = false;

export const metadata: Metadata = { title: "Unsubscribe from newsletter", robots: { index: false, follow: false } };

export default async function Page() {
  const available = await newsletterAvailable();
  return <main id="main-content" tabIndex={-1} className="ds-container contact-page"><h1 className="text-4xl font-semibold">Unsubscribe</h1>
    {available ? <>
      <p className="ds-muted mt-4">Confirm that you want to stop receiving the newsletter.</p>
      <NewsletterTokenAction action="unsubscribe" /><NewsletterReplacement />
    </> : <p className="ds-muted mt-4">Newsletter is not currently available.</p>}</main>;
}
