import Image from "next/image";
import Link from "next/link";
import { portfolioMediaUrl } from "@/lib/portfolio";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { safeExternalUrl } from "@/lib/career";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { getServices, type PublicService } from "@/lib/public-editorial";
import { getSiteCopy, getSiteFeatures } from "@/lib/public-site";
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

function ServiceCard({ item, copy, testimonials }: { item: PublicService; copy: Copy; testimonials: Testimonial[] }) {
  const link = safeExternalUrl(item.public_url);
  return <article className="service-block" id={`service-${item.slug}`}>
    {item.category && <p className="ds-muted">{item.category}</p>}
    <h2 className="text-3xl font-semibold">{item.name}</h2>
    {item.price && <PriceLine price={item.price} quoteLabel={copy("services.quote_label")} />}
    {item.summary && <p className="editorial-copy">{item.summary}</p>}
    {item.deliverables.length > 0 && <section className="mt-6"><h3 className="text-lg font-semibold">Deliverables</h3>
      <ul className="service-list">{item.deliverables.map((entry) => <li key={entry}>{entry}</li>)}</ul></section>}
    {item.technologies.length > 0 && <ul className="portfolio-tech-list mt-4" aria-label="Technologies">{item.technologies.map((entry) => <li key={entry}>{entry}</li>)}</ul>}
    {item.related_projects.length > 0 && <section className="mt-6"><h3 className="text-lg font-semibold">Related case studies</h3>
      <ul className="service-related">{item.related_projects.map((project) => {
        const src = portfolioMediaUrl(project.cover?.url);
        return <li key={project.slug} className="service-related-item">
          {src && project.cover && <Image src={src} alt={project.cover.alt} width={Math.min(project.cover.width, 320)} height={Math.min(project.cover.height, 200)}
            sizes="(min-width: 768px) 160px, 40vw" className="service-related-image" />}
          <Link className="ds-link" href={`/work/${encodeURIComponent(project.slug)}`}>{project.title}</Link></li>;
      })}</ul></section>}
    <TestimonialSection id={`service-${item.slug}-testimonials`} title={copy("services.testimonials_title")} items={testimonials} className="mt-6" />
    {link && <a href={link} className="ds-link mt-4 inline-block text-sm" target="_blank" rel="noopener noreferrer">Public reference<span className="sr-only"> for {item.name}</span></a>}
    <p className="mt-6"><Link className="ds-button ds-button-primary" href={`/contact?type=${encodeURIComponent(item.enquiry_type)}`}>{copy("services.cta")}</Link></p>
  </article>;
}

export async function ServicesPage() {
  const result = await readPublicOrUnavailable(getServices());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const items = result.data;
  const [copy, features, extras] = await Promise.all([getSiteCopy(), getSiteFeatures(), extrasOrNone()]);
  // Phase R10 part 2: the owner's steps (the launch steps until some are published) and the services questions.
  const steps = extras.process_steps.length ? extras.process_steps : DEFAULT_STEPS;
  // Phase R10: each service shows the testimonials about it (only when Testimonials is switched on).
  const testimonials = features.testimonials ? await testimonialsOrNone() : [];
  return <main id="main-content" tabIndex={-1} className="ds-container editorial-page">
    <header><p className="ds-muted">{copy("services.eyebrow")}</p><h1>{copy("services.title")}</h1>
      <p className="editorial-intro">{copy("services.intro")}</p></header>
    {items.length === 0 && <p className="ds-muted mt-8">No services are published yet.</p>}
    {items.length > 0 && <div className="service-blocks">{items.map((item) => <ServiceCard key={item.slug} item={item} copy={copy}
      testimonials={testimonials.filter((entry) => entry.service === item.slug).slice(0, 4)} />)}</div>}
    <section aria-labelledby="how-i-work" className="mt-16">
      <h2 id="how-i-work" className="text-2xl font-semibold">{copy("services.process_title")}</h2>
      <ol className="how-steps mt-6">{steps.map((step) => <li key={step.title}>{step.title}
        {step.description && <span className="how-step-description">{step.description}</span>}</li>)}</ol>
    </section>
    <FaqSection id="services-faq" title={copy("services.faq_title")} items={faqsFor(extras.faqs, "services")} className="mt-16" />
  </main>;
}
