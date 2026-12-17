import { pageMetadata, publicName, routeDescription } from "@/lib/seo";
import { Suspense } from "react";
import { ContactForm } from "@/components/public/contact-form";
import { getPublicSite } from "@/lib/public-site";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { ChannelCards, channelsFor } from "@/components/public/social-icons";
import { makeCopy } from "@/lib/site-copy";
import { FaqSection } from "@/components/public/faq";
import { extrasOrNone } from "@/lib/public-extras";
import { faqsFor } from "@/lib/extras";
export const instant = false;

export async function generateMetadata() {
  const name = await publicName();
  return pageMetadata("Contact", "/contact", routeDescription(["Get in touch with ", name + " about a project, a role, teaching or speaking."], name));
}

function ContactFormFallback() {
  return <p className="ds-muted">Loading the form…</p>;
}

export default async function Page() {
  const result = await readPublicOrUnavailable(getPublicSite());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const site = result.data;
  const contact = site.contact;
  const safeEmail = contact?.email && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(contact.email) ? contact.email : "";
  const whatsapp = contact?.whatsapp && /^\d{8,15}$/.test(contact.whatsapp) ? contact.whatsapp : "";
  const location = contact?.location?.trim() || "";
  // Phase R2: email, WhatsApp and the social links placed on the contact page, as cards with their icons.
  const channels = channelsFor("contact", site.social_links, { email: safeEmail, whatsapp });
  const copy = makeCopy(site.copy);
  // Phase R10 part 2: questions for the contact page (empty unless FAQ is switched on).
  const faqs = faqsFor((await extrasOrNone()).faqs, "contact");
  return <main id="main-content" tabIndex={-1} className="ds-container contact-page">
    <h1 className="text-4xl font-semibold">{copy("contact.title")}</h1><p className="ds-muted mt-3">{copy("contact.intro")}</p>
    <div className="contact-layout"><section><h2 className="text-xl font-semibold">{copy("contact.form_title")}</h2><Suspense fallback={<ContactFormFallback />}><ContactForm types={site.enquiry_types} /></Suspense></section>
      <aside><h2 className="text-xl font-semibold">{copy("contact.channels_title")}</h2>
        <ChannelCards channels={channels} />
        {location && <p className="mt-4 ds-muted">Based in {location}</p>}
        {!channels.length && !location && <p className="ds-muted mt-4">No additional public contact details are available.</p>}
      </aside></div>
    <FaqSection id="contact-faq" title={copy("contact.faq_title")} items={faqs} className="mt-16" />
  </main>;
}
