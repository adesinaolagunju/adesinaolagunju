import { ContactForm } from "@/components/public/contact-form";
import { getPublicSite } from "@/lib/public-site";
import { pageMetadata } from "@/lib/seo";
export const instant = false;

export function generateMetadata() { return pageMetadata("Contact", "/contact"); }

export default async function Page() {
  const site = await getPublicSite();
  const email = process.env.PUBLIC_CONTACT_EMAIL ?? "";
  const safeEmail = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) && !/[\r\n]/.test(email) ? email : "";
  const phone = process.env.PUBLIC_WHATSAPP_NUMBER ?? "";
  const whatsapp = /^\d{8,15}$/.test(phone) ? `https://wa.me/${phone}` : "";
  return <main id="main-content" tabIndex={-1} className="ds-container contact-page">
    <h1 className="text-4xl font-semibold">Contact</h1><p className="ds-muted mt-3">Send a message using the form below.</p>
    <div className="contact-layout"><section><h2 className="text-xl font-semibold">Send a message</h2><ContactForm /></section>
      <aside><h2 className="text-xl font-semibold">Other ways to connect</h2>
        {safeEmail && <p className="mt-4"><a className="ds-link" href={`mailto:${safeEmail}`}>{safeEmail}</a></p>}
        {whatsapp && <p className="mt-4"><a className="ds-link" href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a></p>}
        {!!site?.social_links.length && <ul className="mt-4 grid gap-2">{site.social_links.map((link) =>
          <li key={link.url}><a className="ds-link" href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a></li>)}</ul>}
        {!safeEmail && !whatsapp && !site?.social_links.length && <p className="ds-muted mt-4">No additional public contact details are available.</p>}
      </aside></div>
  </main>;
}
