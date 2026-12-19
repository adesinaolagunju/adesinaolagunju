import { pageMetadata, publicName, routeDescription } from "@/lib/seo";
import { Suspense } from "react";
import { MapPin } from "lucide-react";
import { Card } from "@/components/ui";
import { AvailabilityPill } from "@/components/public/availability-pill";
import { LocalTime } from "@/components/public/chrome-parts";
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
  const availability = site.chrome?.availability ?? null;
  const timeZone = site.chrome?.footer.time_zone ?? null;
  return <main id="main-content" tabIndex={-1} className="flex-1">
    <header className="r7-hero">
      <div className="ui-container r7-hero-inner">
        <h1 className="r7-title">{copy("contact.title")}</h1>
        <p className="r7-lede">{copy("contact.intro")}</p>
        {(availability || timeZone || location) && <div className="r7-hero-meta">
          {availability && <AvailabilityPill value={availability} />}
          {location && <p className="r7-location"><MapPin aria-hidden="true" size={16} />Based in {location}</p>}
          {timeZone && <LocalTime timeZone={timeZone} />}
        </div>}
      </div>
    </header>
    <div className="ui-container r7-sheet contact-sheet">
      <div className="contact-layout">
        <Card as="section" aria-labelledby="contact-form-title" className="contact-form-card">
          <h2 id="contact-form-title" className="contact-section-title">{copy("contact.form_title")}</h2>
          <Suspense fallback={<ContactFormFallback />}><ContactForm types={site.enquiry_types} /></Suspense>
        </Card>
        <aside aria-labelledby="contact-channels-title" className="contact-aside">
          <h2 id="contact-channels-title" className="contact-section-title">{copy("contact.channels_title")}</h2>
          <ChannelCards channels={channels} />
          {!channels.length && !location && <p className="ds-muted mt-4">No additional public contact details are available.</p>}
        </aside>
      </div>
      <FaqSection id="contact-faq" title={copy("contact.faq_title")} items={faqs} className="r7-section" />
    </div>
  </main>;
}
