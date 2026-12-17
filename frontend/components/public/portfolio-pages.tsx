import { Breadcrumbs } from "@/components/public/breadcrumbs";
import Image from "next/image";
import Link from "next/link";
import { makeCopy, type Copy } from "@/lib/site-copy";
import { getSiteCopy, getSiteFeatures } from "@/lib/public-site";
import { testimonialsOrNone } from "@/lib/public-features";
import { TestimonialSection } from "@/components/public/testimonials";
import { PortfolioGrid } from "@/components/public/portfolio-grid";
import { formatRange } from "@/lib/career";
import { workTypeLabel } from "@/lib/portfolio";
import { portfolioExternalUrl, portfolioMediaUrl,
  type PublicLink, type PublicMetric, type PublicProjectDetail, type PublicSection } from "@/lib/portfolio";
import { getPublicPortfolio, getPublicProject } from "@/lib/public-portfolio";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import type { PublicPortfolio } from "@/lib/portfolio";
import { NAVIGATION } from "@/lib/public-site";

function PortfolioNav() {
  const links = NAVIGATION.filter((item) => item.key === "work" || item.key === "experience");
  return <nav aria-label="Portfolio pages" className="career-nav">{links.map((item) =>
    <Link key={item.key} className="ds-link text-sm" href={item.href}>{item.label}</Link>)}</nav>;
}

function ExternalLink({ link }: { link: PublicLink }) {
  const url = portfolioExternalUrl(link.url);
  if (!url) return null;
  return <a className="ds-link text-sm" href={url} target="_blank" rel="noopener noreferrer">
    {link.label}<span className="sr-only"> (opens in a new tab)</span>
  </a>;
}

function SectionBlock({ section }: { section: PublicSection }) {
  return <section id={`section-${section.slug}`} className="portfolio-section">
    <p className="ds-muted text-sm">{section.kind}</p>
    <h2 className="mt-2 text-2xl font-semibold">{section.title}</h2>
    <p className="ds-prose mt-3 whitespace-pre-wrap">{section.body}</p>
  </section>;
}

function MetricList({ metrics }: { metrics: PublicMetric[] }) {
  if (!metrics.length) return null;
  return <dl className="portfolio-metrics">{metrics.map((metric) => <div key={metric.label} className="ds-card">
    <dt className="ds-muted text-sm">{metric.label}</dt>
    <dd className="mt-2">
      <span className="text-2xl font-semibold">{metric.value}</span>
      {metric.evidence_note && <span className="ds-muted mt-2 block text-sm">Evidence: {metric.evidence_note}</span>}
    </dd>
  </div>)}</dl>;
}

function Gallery({ items }: { items: PublicProjectDetail["media"] }) {
  if (!items.length) return null;
  return <section aria-labelledby="portfolio-gallery" className="portfolio-section">
    <h2 id="portfolio-gallery" className="text-2xl font-semibold">Gallery</h2>
    <div className="portfolio-gallery">{items.map((item, index) => {
      const url = portfolioMediaUrl(item.url);
      if (!url) return null;
      return <figure key={`${item.url}-${index}`}>
        <Image sizes={"(min-width: 1200px) 1200px, 100vw"} src={url} alt={item.alt} width={Math.min(item.width, 1200)} height={Math.min(item.height, 800)} className="portfolio-image" />
        {(item.caption || item.credit) && <figcaption className="ds-muted mt-2 text-sm">
          {[item.caption, item.credit].filter(Boolean).join(" · ")}
        </figcaption>}
      </figure>;
    })}</div>
  </section>;
}

export function PortfolioPageContent({ portfolio, preview = false, copy = makeCopy() }: { portfolio: PublicPortfolio; preview?: boolean; copy?: Copy }) {
  const Main = preview ? "div" : "main";
  return <Main {...(!preview ? { id: "main-content", tabIndex: -1 } : {})} className={preview ? "" : "ds-container flex-1 py-16 sm:py-24"}>
    {!preview && <PortfolioNav />}
    <header className={preview ? "portfolio-hero" : "portfolio-hero mt-10"}>
      <p className="ds-muted">{copy("work.eyebrow")}</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{copy("work.title")}</h1>
      {portfolio.headline && <p className="editorial ds-muted mt-4 text-xl">{portfolio.headline}</p>}
      {!preview && <p className="ds-muted mt-3 text-sm">{copy("work.intro")}</p>}
    </header>
    <div className="mt-12"><PortfolioGrid portfolio={portfolio} readMore={copy("work.read_more")} /></div>
  </Main>;
}

export async function PortfolioPage() {
  // Section switched off (not in navigation) or unknown -> 404. Backend trouble -> error page.
  const result = await readPublicOrUnavailable(getPublicPortfolio());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const portfolio = result.data;
  return <PortfolioPageContent portfolio={portfolio} copy={await getSiteCopy()} />;
}

export async function CaseStudyPage({ slug }: { slug: string }) {
  const result = await readPublicOrUnavailable(getPublicProject(slug));
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/work" parentLabel="Work" />;
  const project = result.data;
  // Phase R10: testimonials about this case study (only when Testimonials is switched on).
  const [copy, features] = await Promise.all([getSiteCopy(), getSiteFeatures()]);
  const testimonials = features.testimonials ? (await testimonialsOrNone()).filter((item) => item.project === project.slug).slice(0, 4) : [];
  const coverUrl = portfolioMediaUrl(project.cover?.url);

  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-16 sm:py-24">
    <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Work", href: "/work" }, { label: project.title }]} />
    <PortfolioNav />
    <article className="mt-10">
      <header className="portfolio-hero">
        <p className="ds-muted">{project.categories.join(" · ")}{project.work_type ? <> · <span className="career-badge">{workTypeLabel(project.work_type)}</span></> : null}</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{project.title}</h1>
        {(formatRange(project) || project.is_ongoing) && <p className="ds-muted mt-3">{[formatRange(project), project.is_ongoing ? "Ongoing" : ""].filter(Boolean).join(" · ")}</p>}
        {project.summary && <p className="editorial ds-muted mt-5 text-xl">{project.summary}</p>}
        <p className="ds-muted mt-4 text-sm"><strong>Role:</strong> {project.role}</p>
      </header>
      {coverUrl && project.cover && <div className="portfolio-hero-media">
        <Image sizes={"(min-width: 1200px) 1200px, 100vw"} src={coverUrl} alt={project.cover.alt} width={Math.min(project.cover.width, 1600)}
          height={Math.min(project.cover.height, 1000)} className="portfolio-image" priority />
        {(project.cover.caption || project.cover.credit) && <p className="ds-muted mt-2 text-sm">
          {[project.cover.caption, project.cover.credit].filter(Boolean).join(" · ")}
        </p>}
      </div>}

      <div className="portfolio-layout">
        <div className="portfolio-main">
          {project.problem && <section className="portfolio-section"><h2 className="text-2xl font-semibold">Problem</h2>
            <p className="ds-prose mt-3 whitespace-pre-wrap">{project.problem}</p></section>}
          {project.solution && <section className="portfolio-section"><h2 className="text-2xl font-semibold">Solution</h2>
            <p className="ds-prose mt-3 whitespace-pre-wrap">{project.solution}</p></section>}
          {project.architecture && <section className="portfolio-section"><h2 className="text-2xl font-semibold">Architecture</h2>
            <p className="ds-prose mt-3 whitespace-pre-wrap">{project.architecture}</p></section>}
          {project.sections.map((section) => <SectionBlock key={section.slug} section={section} />)}
          {project.outcomes && <section className="portfolio-section"><h2 className="text-2xl font-semibold">Outcomes</h2>
            <p className="ds-prose mt-3 whitespace-pre-wrap">{project.outcomes}</p></section>}
          {project.lessons && <section className="portfolio-section"><h2 className="text-2xl font-semibold">Lessons</h2>
            <p className="ds-prose mt-3 whitespace-pre-wrap">{project.lessons}</p></section>}
          <Gallery items={project.media} />
        </div>
        <aside className="portfolio-aside" aria-label="Project facts">
          <dl className="portfolio-facts">
            <div><dt>Role</dt><dd>{project.role || "Not published"}</dd></div>
            <div><dt>Work type</dt><dd>{workTypeLabel(project.work_type)}</dd></div>
            {(formatRange(project) || project.is_ongoing) && <div><dt>Dates</dt><dd>{formatRange(project) || "Ongoing"}{formatRange(project) && project.is_ongoing ? " (ongoing)" : ""}</dd></div>}
            {project.technologies.length > 0 && <div><dt>Technologies</dt><dd><ul className="career-tags">{project.technologies.map((item) =>
              <li key={item.slug}>{item.name}</li>)}</ul></dd></div>}
            {project.links.map((item) => <div key={`${item.label}-${item.url}`}><dt>{item.label}</dt><dd><ExternalLink link={item} /></dd></div>)}
          </dl>
          {project.metrics.length > 0 && <section className="portfolio-evidence" aria-labelledby="evidence-heading">
            <h2 id="evidence-heading" className="text-xl font-semibold">Outcomes and evidence</h2>
            <MetricList metrics={project.metrics} />
          </section>}
        </aside>
      </div>

      <TestimonialSection id="case-study-testimonials" title={copy("work.testimonials_title")} items={testimonials} className="portfolio-related" />
      {project.related_projects.length > 0 && <section className="portfolio-related" aria-labelledby="related-heading">
        <h2 id="related-heading" className="text-2xl font-semibold">Related work</h2>
        <ul className="portfolio-related-list">{project.related_projects.map((item) => <li key={item.slug}>
          <Link className="ds-link" href={`/work/${item.slug}`}>{item.title}</Link>
          {item.categories.length > 0 && <span className="ds-muted text-sm"> · {item.categories.join(" · ")}</span>}
        </li>)}</ul>
      </section>}
      <section className="portfolio-closing" aria-labelledby="case-study-cta"><h2 id="case-study-cta">Need something similar? Let&apos;s talk.</h2>
        <p className="mt-4"><Link className="ds-button ds-button-primary" href="/contact?type=web_project">Let&apos;s talk</Link></p>
      </section>
      <p className="mt-12"><Link className="ds-link" href="/work">Back to all case studies</Link></p>
    </article>
  </main>;
}
