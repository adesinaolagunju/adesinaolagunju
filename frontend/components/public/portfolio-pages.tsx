import { Breadcrumbs } from "@/components/public/breadcrumbs";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, Code2 } from "lucide-react";
import { Badge, Button, Card, CardTitle, DeviceFrame, Section } from "@/components/ui";
import { makeCopy, type Copy } from "@/lib/site-copy";
import { getSiteCopy, getSiteFeatures } from "@/lib/public-site";
import { testimonialsOrNone } from "@/lib/public-features";
import { TestimonialSection } from "@/components/public/testimonials";
import { PortfolioGrid, ProjectCover } from "@/components/public/portfolio-grid";
import { CaseStudyGallery, type GalleryShot } from "@/components/public/case-study-gallery";
import { formatRange } from "@/lib/career";
import { workTypeLabel } from "@/lib/portfolio";
import { portfolioExternalUrl, portfolioMediaUrl,
  type PublicLink, type PublicMetric, type PublicProjectDetail, type PublicSection } from "@/lib/portfolio";
import { frameFor, workStats } from "@/lib/portfolio-view";
import { paragraphsOf } from "@/lib/profile-pages";
import { getPublicPortfolio, getPublicProject } from "@/lib/public-portfolio";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import type { PublicPortfolio } from "@/lib/portfolio";

function LinkButton({ link, primary }: { link: PublicLink; primary: boolean }) {
  const url = portfolioExternalUrl(link.url);
  if (!url) return null;
  return <Button asChild variant={primary ? "solid" : "outline"}>
    <a href={url} target="_blank" rel="noopener noreferrer">{link.kind === "repository" ? <Code2 aria-hidden="true" size={18} /> : null}{link.label}
      <ArrowUpRight aria-hidden="true" size={16} /><span className="sr-only"> (opens in a new tab)</span></a>
  </Button>;
}

function ExternalLink({ link }: { link: PublicLink }) {
  const url = portfolioExternalUrl(link.url);
  if (!url) return null;
  return <a className="ds-link" href={url} target="_blank" rel="noopener noreferrer">
    {link.label}<span className="sr-only"> (opens in a new tab)</span>
  </a>;
}

/** The story sections in reading order, with stable anchors (`#problem`, `#section-<slug>` …) for the contents list. */
type StoryBlock = { id: string; kicker?: string; title: string; body: string };
function storyBlocks(project: PublicProjectDetail): StoryBlock[] {
  const fixed = (id: string, title: string, body?: string): StoryBlock[] => body ? [{ id, title, body }] : [];
  return [
    ...fixed("problem", "Problem", project.problem),
    ...fixed("solution", "Solution", project.solution),
    ...fixed("architecture", "Architecture", project.architecture),
    ...project.sections.map((section: PublicSection) => ({ id: `section-${section.slug}`, kicker: section.kind === "custom" ? undefined : SECTION_KIND[section.kind],
      title: section.title, body: section.body })),
    ...fixed("outcomes", "Outcomes", project.outcomes),
    ...fixed("lessons", "Lessons", project.lessons),
  ];
}
const SECTION_KIND: Record<string, string> = { problem: "Problem", solution: "Solution", architecture: "Architecture", outcome: "Outcome", lessons: "Lessons" };

function Metrics({ metrics }: { metrics: PublicMetric[] }) {
  return <ul className="case-metrics">{metrics.map((metric) => <li key={metric.label} className="case-metric">
    <p className="case-metric-value">{metric.value}</p>
    <p className="case-metric-label">{metric.label}</p>
    {metric.evidence_note && <p className="case-metric-evidence">Evidence: {metric.evidence_note}</p>}
  </li>)}</ul>;
}

export function PortfolioPageContent({ portfolio, preview = false, copy = makeCopy() }: { portfolio: PublicPortfolio; preview?: boolean; copy?: Copy }) {
  const Main = preview ? "div" : "main";
  const stats = workStats(portfolio);
  return <Main {...(!preview ? { id: "main-content", tabIndex: -1 } : {})} className={preview ? "" : "flex-1"}>
    <header className="r7-hero">
      <div className="ui-container r7-hero-inner">
        <p className="ui-eyebrow">{copy("work.eyebrow")}</p>
        <h1 className="r7-title">{copy("work.title")}</h1>
        {portfolio.headline && <p className="editorial r7-lede">{portfolio.headline}</p>}
        {!preview && <p className="r7-meta">{copy("work.intro")}</p>}
        {stats.length > 0 && <dl className="work-stats">{stats.map((item) => <div key={item.label}><dt className="sr-only">{item.label}</dt>
          <dd><span className="work-stat-value">{item.value}</span> <span aria-hidden="true">{item.label}</span></dd></div>)}</dl>}
      </div>
    </header>
    <div className="ui-container r7-sheet work-sheet"><PortfolioGrid portfolio={portfolio} readMore={copy("work.read_more")} /></div>
  </Main>;
}

export async function PortfolioPage() {
  // Section switched off (not in navigation) or unknown -> 404. Backend trouble -> error page.
  const result = await readPublicOrUnavailable(getPublicPortfolio());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const portfolio = result.data;
  return <PortfolioPageContent portfolio={portfolio} copy={await getSiteCopy()} />;
}

/** The list, for previous/next; never fails the case study. */
async function portfolioOrNull(): Promise<PublicPortfolio | null> {
  try { const result = await getPublicPortfolio(); return result.ok ? result.data : null; } catch { return null; }
}

export async function CaseStudyPage({ slug }: { slug: string }) {
  const result = await readPublicOrUnavailable(getPublicProject(slug));
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/work" parentLabel="Work" />;
  const project = result.data;
  // Phase R10: testimonials about this case study (only when Testimonials is switched on).
  const [copy, features, portfolio] = await Promise.all([getSiteCopy(), getSiteFeatures(), portfolioOrNull()]);
  const testimonials = features.testimonials ? (await testimonialsOrNone()).filter((item) => item.project === project.slug).slice(0, 4) : [];
  const order = portfolio?.projects ?? [];
  const position = order.findIndex((item) => item.slug === project.slug);
  return <CaseStudyView project={project} copy={copy} testimonials={testimonials}
    previous={position > 0 ? order[position - 1] : null} next={position >= 0 && position < order.length - 1 ? order[position + 1] : null} />;
}

/**
 * The case study page body (phase R9: shared by the public page and the Studio's side-by-side preview, which passes
 * the saved draft from the admin preview endpoint).
 */
export function CaseStudyView({ project, copy, testimonials, previous, next }: {
  project: PublicProjectDetail; copy: Copy; testimonials: Awaited<ReturnType<typeof testimonialsOrNone>>;
  previous: { slug: string; title: string } | null; next: { slug: string; title: string } | null;
}) {
  const coverUrl = portfolioMediaUrl(project.cover?.url);
  const range = formatRange(project);
  const blocks = storyBlocks(project);
  const actionLinks = project.links.filter((item) => item.kind === "demo" || item.kind === "repository").slice(0, 2);
  const otherLinks = project.links.filter((item) => !actionLinks.includes(item));
  const shots: GalleryShot[] = project.media.flatMap((item) => {
    const url = portfolioMediaUrl(item.url);
    return url ? [{ url, alt: item.alt, width: item.width, height: item.height, caption: item.caption, credit: item.credit }] : [];
  });
  const platform = [project.application_category, project.operating_system].filter(Boolean).join(" · ");
  const facts = [
    project.role ? { label: "Role", value: project.role } : null,
    { label: "Type", value: workTypeLabel(project.work_type) },
    range || project.is_ongoing ? { label: "Timeline", value: project.is_ongoing ? (range ? `${range.split(" – ")[0]} – now` : "Ongoing") : range } : null,
    platform ? { label: "Platform", value: platform } : null,
    { label: "Status", value: project.is_ongoing ? "Ongoing" : project.end_year ? "Completed" : null },
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact?.value));
  const contents = [
    ...blocks.map((block) => ({ id: block.id, label: block.title })),
    ...(project.metrics.length ? [{ id: "results", label: "Results" }] : []),
    ...(shots.length ? [{ id: "gallery", label: "Gallery" }] : []),
    ...(project.technologies.length ? [{ id: "stack", label: "Tech stack" }] : []),
  ];

  return <main id="main-content" tabIndex={-1} className="flex-1">
    <article>
      <header className="r7-hero case-hero">
        <div className="ui-container r7-hero-inner">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Work", href: "/work" }, { label: project.title }]} />
          <div className="work-card-kicker">
            {project.categories.length > 0 && <span className="ui-eyebrow">{project.categories.join(" · ")}</span>}
            {project.work_type && <Badge outline>{workTypeLabel(project.work_type)}</Badge>}
          </div>
          <h1 className="r7-title">{project.title}</h1>
          {project.summary && <p className="editorial r7-lede">{project.summary}</p>}
          {actionLinks.length > 0 && <div className="r7-actions">{actionLinks.map((link, index) => <LinkButton key={`${link.label}-${link.url}`} link={link} primary={index === 0} />)}</div>}
        </div>
      </header>

      {coverUrl && project.cover && <div className="ui-container case-cover">
        <DeviceFrame kind={frameFor(project)} caption={(project.cover.caption || project.cover.credit) ? [project.cover.caption, project.cover.credit].filter(Boolean).join(" · ") : undefined}>
          <Image sizes="(min-width: 1280px) 1200px, 100vw" src={coverUrl} alt={project.cover.alt} width={Math.min(project.cover.width, 1600)}
            height={Math.min(project.cover.height, 1000)} className="work-shot" priority />
        </DeviceFrame>
      </div>}

      <div className="ui-container">
        {facts.length > 0 && <section aria-label="Project facts" className="case-facts"><dl>{facts.map((fact) => <div key={fact.label}>
          <dt>{fact.label}</dt><dd>{fact.value}</dd>
        </div>)}</dl></section>}

        <div className="case-layout">
          {contents.length > 1 && <nav aria-label="On this page" className="case-toc">
            <p className="case-toc-title">On this page</p>
            <ol>{contents.map((item) => <li key={item.id}><a href={`#${item.id}`}>{item.label}</a></li>)}</ol>
          </nav>}
          <div className="case-main">
            {blocks.map((block) => <section key={block.id} id={block.id} aria-labelledby={`${block.id}-title`} className="case-section">
              {block.kicker && block.kicker !== block.title && <p className="ui-eyebrow">{block.kicker}</p>}
              <h2 id={`${block.id}-title`}>{block.title}</h2>
              {paragraphsOf(block.body).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
            </section>)}
            {project.metrics.length > 0 && <section id="results" aria-labelledby="results-title" className="case-section">
              <h2 id="results-title">Results</h2>
              <Metrics metrics={project.metrics} />
            </section>}
            {shots.length > 0 && <section id="gallery" aria-labelledby="gallery-title" className="case-section">
              <h2 id="gallery-title">Gallery</h2>
              <CaseStudyGallery title={`${project.title} screenshots`} shots={shots} />
            </section>}
            {project.technologies.length > 0 && <section id="stack" aria-labelledby="stack-title" className="case-section">
              <h2 id="stack-title">Tech stack</h2>
              <ul className="r7-chips case-stack">{project.technologies.map((item) => <li key={item.slug}>{item.name}</li>)}</ul>
            </section>}
            {otherLinks.length > 0 && <section aria-labelledby="links-title" className="case-section">
              <h2 id="links-title">Links</h2>
              <ul className="case-links">{otherLinks.map((item) => <li key={`${item.label}-${item.url}`}><ExternalLink link={item} /></li>)}</ul>
            </section>}
          </div>
        </div>

        <TestimonialSection id="case-study-testimonials" title={copy("work.testimonials_title")} items={testimonials} className="portfolio-related" />

        {(previous || next) && <nav aria-label="More case studies" className="case-pager">
          {previous && <Link href={`/work/${previous.slug}`} className="case-pager-link" data-dir="previous">
            <span className="r7-meta"><ArrowLeft aria-hidden="true" size={16} /> Previous</span><span className="case-pager-title">{previous.title}</span></Link>}
          {next && <Link href={`/work/${next.slug}`} className="case-pager-link" data-dir="next">
            <span className="r7-meta">Next <ArrowRight aria-hidden="true" size={16} /></span><span className="case-pager-title">{next.title}</span></Link>}
        </nav>}

        {project.related_projects.length > 0 && <section className="portfolio-related" aria-labelledby="related-heading">
          <h2 id="related-heading" className="r7-section-title">Related work</h2>
          <ul className="work-grid">{project.related_projects.map((item) => <Card as="li" key={item.slug} interactive padding="none" className="work-card">
            <div className="work-card-media"><ProjectCover project={item} sizes="(min-width: 1024px) 33vw, 100vw" /></div>
            <div className="ui-card-body">
              {item.categories.length > 0 && <span className="ui-eyebrow">{item.categories.join(" · ")}</span>}
              <CardTitle as="h3" href={`/work/${item.slug}`}>{item.title}</CardTitle>
              {item.summary && <p className="work-card-summary">{item.summary}</p>}
            </div>
          </Card>)}</ul>
        </section>}
      </div>

      <Section variant="primary" title={"Need something similar? Let’s talk."} headingLevel={2} id="case-study-cta" className="case-cta"
        actions={<Button asChild variant="highlight" size="lg"><Link href="/contact?type=web_project">Let&apos;s talk</Link></Button>}>
        <p><Link className="case-cta-back" href="/work">Back to all case studies</Link></p>
      </Section>
    </article>
  </main>;
}
