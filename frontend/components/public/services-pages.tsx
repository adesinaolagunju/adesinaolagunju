import Link from "next/link";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { safeExternalUrl } from "@/lib/career";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { getServices, type PublicService } from "@/lib/public-editorial";

const HOW_I_WORK = ["Enquiry", "Scoping call", "Proposal", "Build", "Handover"];

function ServiceCard({ item }: { item: PublicService }) {
  const link = safeExternalUrl(item.public_url);
  return <article className="ds-card editorial-profile">
    {item.category && <p className="editorial-kicker">{item.category}</p>}
    <h2>{item.name}</h2>
    {item.summary && <p className="editorial-copy">{item.summary}</p>}
    {item.deliverables.length > 0 && <section className="mt-4"><h3 className="font-semibold">Deliverables</h3>
      <ul className="career-list mt-2">{item.deliverables.map((entry) => <li key={entry}>{entry}</li>)}</ul></section>}
    {item.technologies.length > 0 && <ul className="career-tags mt-4" aria-label="Technologies">{item.technologies.map((entry) => <li key={entry}>{entry}</li>)}</ul>}
    {item.related_projects.length > 0 && <section className="mt-4"><h3 className="font-semibold">Related case studies</h3>
      <ul className="mt-2 grid gap-1">{item.related_projects.map((project) => <li key={project.slug}>
        <Link className="ds-link" href={`/work/${encodeURIComponent(project.slug)}`}>{project.title}</Link></li>)}</ul></section>}
    {link && <a href={link} className="ds-link mt-4 inline-block text-sm" target="_blank" rel="noopener noreferrer">Public reference<span className="sr-only"> for {item.name}</span></a>}
    <p className="mt-4"><Link className="ds-button ds-button-primary" href={`/contact?type=${encodeURIComponent(item.enquiry_type)}`}>Discuss your project</Link></p>
  </article>;
}

export async function ServicesPage() {
  const result = await readPublicOrUnavailable(getServices());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const items = result.data;
  return <main id="main-content" tabIndex={-1} className="ds-container editorial-page">
    <header><p className="editorial-kicker">Work together</p><h1>Services</h1>
      <p className="editorial-intro">Services currently offered. Pick one to start an enquiry.</p></header>
    {items.length === 0 && <p className="ds-muted mt-8">No services are published yet.</p>}
    {items.length > 0 && <div className="editorial-grid">{items.map((item) => <ServiceCard key={item.slug} item={item} />)}</div>}
    <section aria-labelledby="how-i-work" className="mt-16">
      <h2 id="how-i-work" className="text-2xl font-semibold">How I work</h2>
      <ol className="mt-4 grid gap-2 sm:grid-cols-5">{HOW_I_WORK.map((step) => <li key={step} className="ds-card">{step}</li>)}</ol>
    </section>
  </main>;
}
