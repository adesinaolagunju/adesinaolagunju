import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import { Button, Card } from "@/components/ui";
import { AvailabilityPill } from "@/components/public/availability-pill";
import { portfolioMediaUrl } from "@/lib/portfolio";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { safeExternalUrl } from "@/lib/career";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { getServices, type PublicService } from "@/lib/public-editorial";
import { getPublicSite, getSiteCopy, getSiteFeatures } from "@/lib/public-site";
import { testimonialsOrNone } from "@/lib/public-features";
import { formatPrice, type ServicePrice } from "@/lib/price";
import type { Testimonial } from "@/lib/testimonials";
import type { Copy } from "@/lib/site-copy";
import { TestimonialSection } from "@/components/public/testimonials";
import { FaqSection } from "@/components/public/faq";
import { extrasOrNone } from "@/lib/public-extras";
import { DEFAULT_STEPS, faqsFor } from "@/lib/extras";


/** Phase R10: "From ₦500,000 / $350 per project" (or "Contact for a quote"), then the owner's note. */
export function PriceLine({ price, quoteLabel }: { price: ServicePrice; quoteLabel: string }) {
  const text = formatPrice(price, quoteLabel);
  return <p className="service-price"><span className="service-price-amount">{text.amount}</span>
    {text.unit && <span className="service-price-unit">{text.unit}</span>}
    {price.note && <span className="service-price-note">({price.note})</span>}</p>;
}

const TECH_LIMIT = 8;

function ServiceCard({ item, copy, testimonials }: { item: PublicService; copy: Copy; testimonials: Testimonial[] }) {
  const link = safeExternalUrl(item.public_url);
  const tech = item.technologies.slice(0, TECH_LIMIT);
  const moreTech = item.technologies.length - tech.length;
  return <Card as="article" className="service-card" id={`service-${item.slug}`} aria-labelledby={`service-${item.slug}-title`}>
    <div className="service-card-head">
      <span className="service-icon" aria-hidden="true"><Sparkles size={20} /></span>
      {item.category && <p className="ui-eyebrow">{item.category}</p>}
    </div>
    <h2 id={`service-${item.slug}-title`} className="service-title">{item.name}</h2>
    {item.summary && <p className="service-summary">{item.summary}</p>}
    {item.price && <PriceLine price={item.price} quoteLabel={copy("services.quote_label")} />}
    {item.deliverables.length > 0 && <section aria-labelledby={`service-${item.slug}-deliverables`} className="service-part">
      <h3 id={`service-${item.slug}-deliverables`} className="service-part-title">Deliverables</h3>
      <ul className="service-checklist">{item.deliverables.map((entry) => <li key={entry}><Check aria-hidden="true" size={18} />{entry}</li>)}</ul>
    </section>}
    {tech.length > 0 && <ul className="r7-chips" aria-label="Technologies">{tech.map((entry) => <li key={entry}>{entry}</li>)}
      {moreTech > 0 && <li className="r7-chip-more">+{moreTech} more<span className="sr-only">: {item.technologies.slice(TECH_LIMIT).join(", ")}</span></li>}</ul>}
    {item.related_projects.length > 0 && <section aria-labelledby={`service-${item.slug}-work`} className="service-part">
      <h3 id={`service-${item.slug}-work`} className="service-part-title">Related case studies</h3>
      <ul className="service-related">{item.related_projects.map((project) => {
        const src = portfolioMediaUrl(project.cover?.url);
        return <li key={project.slug} className="service-related-item">
          {src && project.cover && <Image src={src} alt="" width={Math.min(project.cover.width, 320)} height={Math.min(project.cover.height, 200)}
            sizes="96px" className="service-related-image" />}
          <Link className="ds-link" href={`/work/${encodeURIComponent(project.slug)}`}>{project.title}</Link></li>;
      })}</ul>
    </section>}
    <TestimonialSection id={`service-${item.slug}-testimonials`} title={copy("services.testimonials_title")} items={testimonials} className="service-part" />
    <div className="service-actions">
      <Button asChild><Link href={`/contact?type=${encodeURIComponent(item.enquiry_type)}`}>{copy("services.cta")}<span className="sr-only"> for {item.name}</span></Link></Button>
      {link && <a href={link} className="ds-link service-reference" target="_blank" rel="noopener noreferrer">Public reference<span className="sr-only"> for {item.name} (opens in a new tab)</span></a>}
    </div>
  </Card>;
}

async function availabilityOrNull() {
  try { const result = await getPublicSite(); return result.ok ? result.data.chrome.availability : null; } catch { return null; }
}

/**
 * /services (phase R7 look): hero with availability and a call to action, service cards (deliverables as a checklist,
 * price when switched on, up to 8 technologies, related case studies, testimonials), numbered steps and FAQ.
 */
export async function ServicesPage() {
  const result = await readPublicOrUnavailable(getServices());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const items = result.data;
  const [copy, features, extras, availability] = await Promise.all([getSiteCopy(), getSiteFeatures(), extrasOrNone(), availabilityOrNull()]);
  // Phase R10 part 2: the owner's steps (the launch steps until some are published) and the services questions.
  const steps = extras.process_steps.length ? extras.process_steps : DEFAULT_STEPS;
  // Phase R10: each service shows the testimonials about it (only when Testimonials is switched on).
  const testimonials = features.testimonials ? await testimonialsOrNone() : [];
  return <main id="main-content" tabIndex={-1} className="flex-1">
    <header className="r7-hero">
      <div className="ui-container r7-hero-inner">
        <p className="ui-eyebrow">{copy("services.eyebrow")}</p>
        <h1 className="r7-title">{copy("services.title")}</h1>
        <p className="r7-lede">{copy("services.intro")}</p>
        {availability && <AvailabilityPill value={availability} />}
        <div className="r7-actions"><Button asChild size="lg"><Link href="/contact">{copy("services.cta")}<ArrowRight aria-hidden="true" size={18} /></Link></Button></div>
      </div>
    </header>
    <div className="ui-container r7-sheet">
      {items.length === 0 && <p className="ds-muted mt-8">No services are published yet.</p>}
      {items.length > 0 && <div className="service-grid">{items.map((item) => <ServiceCard key={item.slug} item={item} copy={copy}
        testimonials={testimonials.filter((entry) => entry.service === item.slug).slice(0, 4)} />)}</div>}
      <section aria-labelledby="how-i-work" className="r7-section">
        <h2 id="how-i-work" className="r7-section-title">{copy("services.process_title")}</h2>
        <ol className="how-steps">{steps.map((step) => <li key={step.title}>{step.title}
          {step.description && <span className="how-step-description">{step.description}</span>}</li>)}</ol>
      </section>
      <FaqSection id="services-faq" title={copy("services.faq_title")} items={faqsFor(extras.faqs, "services")} className="r7-section" />
    </div>
  </main>;
}
