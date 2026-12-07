import { pageMetadata, publicName, routeDescription } from "@/lib/seo";
import { Suspense } from "react";
import { ContactForm } from "@/components/public/contact-form";
import { getPublicSite } from "@/lib/public-site";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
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
  const whatsapp = contact?.whatsapp && /^\d{8,15}$/.test(contact.whatsapp) ? `https://wa.me/${contact.whatsapp}` : "";
  const location = contact?.location?.trim() || "";
  return <main id="main-content" tabIndex={-1} className="ds-container contact-page">
    <h1 className="text-4xl font-semibold">Contact</h1><p className="ds-muted mt-3">Send a message using the form below.</p>
    <div className="contact-layout"><section><h2 className="text-xl font-semibold">Send a message</h2><Suspense fallback={<ContactFormFallback />}><ContactForm /></Suspense></section>
      <aside><h2 className="text-xl font-semibold">Other ways to connect</h2>
        {safeEmail && <p className="mt-4"><a className="ds-link" href={`mailto:${safeEmail}`}>{safeEmail}</a></p>}
        {whatsapp && <p className="mt-4"><a className="ds-link" href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a></p>}
        {location && <p className="mt-4">{location}</p>}
        {!!site.social_links.length && <ul className="mt-4 grid gap-2">{site.social_links.map((link) =>
          <li key={link.url}><a className="ds-link" href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a></li>)}</ul>}
        {!safeEmail && !whatsapp && !location && !site.social_links.length && <p className="ds-muted mt-4">No additional public contact details are available.</p>}
      </aside></div>
  </main>;
}
