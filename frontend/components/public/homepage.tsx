import Image from "next/image";
import Link from "next/link";
import { safeMediaUrl } from "@/lib/career";
import { workTypeLabel } from "@/lib/portfolio";
import type { HomeArticle, HomeCard, HomeImage, HomeInitiative, HomeProject, Homepage } from "@/lib/public-home";

const STAGE_LABEL: Record<string, string> = { active: "Active", experiment: "Experiment", future: "Future" };
const DEFAULT_INVITATION = "Have a project or an idea to discuss?";

/** "12 March 2026, 8 min read" (no middle dots). UTC so the server and the browser agree. */
export function articleMeta(article: HomeArticle): string {
  const date = article.published_at
    ? new Date(article.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    : "";
  const minutes = article.reading_time > 0 ? `${article.reading_time} min read` : "";
  return [date, minutes].filter(Boolean).join(", ");
}

function Photo({ image, priority = false, sizes }: { image: HomeImage; priority?: boolean; sizes: string }) {
  const src = safeMediaUrl(image.url);
  if (!src) return null;
  const x = Math.max(0, Math.min(1, image.focal_x));
  const y = Math.max(0, Math.min(1, image.focal_y));
  return <Image src={src} alt={image.alt} width={image.width} height={image.height} sizes={sizes}
    priority={priority} fetchPriority={priority ? "high" : undefined} style={{ objectPosition: `${x * 100}% ${y * 100}%` }} />;
}

/** The hero: navy band, name and brand statement on the left, the portrait overlapping into the paper below. */
function Hero({ data }: { data: Homepage }) {
  const portrait = data.portrait && safeMediaUrl(data.portrait.url) ? data.portrait : null;
  const initials = data.name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return <section className="home-hero" aria-labelledby="home-name">
    <div className="home-hero-inner ds-container">
      <div className="home-hero-copy">
        <h1 id="home-name">{data.name}</h1>
        {data.brand_statement.length > 0 && <p className="home-statement">{data.brand_statement.map((line) => <span key={line} className="home-statement-line">{line}</span>)}</p>}
        {data.bio && <p className="home-intro">{data.bio}</p>}
        <div className="home-actions">
          <Link href="/work" className="home-button-gold">Explore my work</Link>
          <Link href="/insights" className="home-outline">Read my insights</Link>
          <Link href="/services" className="home-text-link">Work with me</Link>
        </div>
      </div>
      <div className="home-portrait-frame">
        {portrait
          ? <Photo image={portrait} priority sizes="(min-width: 768px) 40vw, 90vw" />
          : <span className="home-initials" aria-hidden="true">{initials}</span>}
      </div>
    </div>
  </section>;
}

function CredibilityStrip({ items }: { items: string[] }) {
  if (!items.length) return null;
  return <section className="home-strip ds-container" aria-label="Highlights">
    <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
  </section>;
}

function Pillars({ items }: { items: { title: string; body: string }[] }) {
  if (!items.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-pillars">
    <h2 id="home-pillars">What guides the work</h2>
    <div className="home-pillar-grid">{items.map((item) => <div key={item.title}>
      <h3>{item.title}</h3>{item.body && <p>{item.body}</p>}
    </div>)}</div>
  </section>;
}

function SelectedWork({ items }: { items: HomeProject[] }) {
  if (!items.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-work">
    <h2 id="home-work">Selected work</h2>
    <div className="home-work-rows">{items.map((item, index) => <article key={item.slug} className={`home-work-row${index % 2 ? " is-reversed" : ""}`}>
      <div className="home-work-image">{item.image
        ? <Photo image={item.image} sizes="(min-width: 768px) 58vw, 100vw" />
        : <span className="home-work-empty">Screenshot withheld</span>}</div>
      <div className="home-work-text">
        {item.work_type && <span className="career-badge">{workTypeLabel(item.work_type)}</span>}
        <h3><Link href={`/work/${encodeURIComponent(item.slug)}`}>{item.title}</Link></h3>
        {item.description && <p>{item.description}</p>}
        <Link href={`/work/${encodeURIComponent(item.slug)}`} className="home-text-link">Read the case study</Link>
      </div>
    </article>)}</div>
  </section>;
}

function Journey({ bio, milestones }: { bio: string; milestones: Homepage["milestones"] }) {
  if (!bio && !milestones.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-journey">
    <h2 id="home-journey">The journey so far</h2>
    {bio && <p className="home-journey-excerpt">{bio}</p>}
    {milestones.length > 0 && <ol className="home-timeline">{milestones.map((item, index) => <li key={`${item.title}-${index}`}>
      {item.year && <span className="home-timeline-year">{item.year}</span>}
      <h3>{item.title}</h3>{item.body && <p>{item.body}</p>}
    </li>)}</ol>}
    <Link href="/about#story" className="home-text-link">Read my story</Link>
  </section>;
}

function LatestInsights({ items }: { items: HomeArticle[] }) {
  if (!items.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-insights">
    <div className="home-section-head"><h2 id="home-insights">Latest insights</h2><Link href="/insights" className="home-text-link">All insights</Link></div>
    <ul className="home-article-list">{items.map((item) => <li key={item.slug}>
      <h3><Link href={`/insights/${encodeURIComponent(item.slug)}`} className="editorial-title">{item.title}</Link></h3>
      {item.description && <p>{item.description}</p>}
      <p className="home-article-meta">{articleMeta(item)}</p>
    </li>)}</ul>
  </section>;
}

function Initiatives({ items, programmes }: { items: HomeInitiative[]; programmes: HomeCard[] }) {
  if (!items.length && !programmes.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-initiatives">
    <div className="home-section-head"><h2 id="home-initiatives">Teaching and initiatives</h2><Link href="/initiatives" className="home-text-link">All initiatives</Link></div>
    <ul className="home-initiative-list">
      {items.map((item) => <li key={item.slug}>
        <h3><Link href="/initiatives">{item.title}</Link></h3>
        {STAGE_LABEL[item.stage] && <span className="career-badge" data-stage={item.stage}>{STAGE_LABEL[item.stage]}</span>}
        {item.description && <p>{item.description}</p>}
      </li>)}
      {programmes.map((item) => <li key={`programme-${item.slug}`}>
        <h3><Link href="/initiatives#teaching">{item.title}</Link></h3>
        {item.description && <p>{item.description}</p>}
      </li>)}
    </ul>
  </section>;
}

function Closing({ text, enquiryHref }: { text: string; enquiryHref: string }) {
  return <section className="home-closing" aria-labelledby="home-closing-heading">
    <div className="ds-container home-closing-inner">
      <h2 id="home-closing-heading">{text || DEFAULT_INVITATION}</h2>
      <div className="home-actions">
        <Link href="/services" className="home-button-gold">Work with me</Link>
        <Link href={enquiryHref || "/contact"} className="home-outline">Get in touch</Link>
      </div>
    </div>
  </section>;
}

export function HomepageContent({ data }: { data: Homepage }) {
  return <main id="main-content" tabIndex={-1} className="home">
    <Hero data={data} />
    <CredibilityStrip items={data.highlights} />
    <Pillars items={data.pillars} />
    <SelectedWork items={data.projects.slice(0, 3)} />
    <Journey bio={data.story_excerpt} milestones={data.milestones.slice(0, 5)} />
    <LatestInsights items={data.articles.slice(0, 3)} />
    <Initiatives items={data.initiatives.slice(0, 3)} programmes={data.programmes.slice(0, 2)} />
    <Closing text={data.closing_invitation} enquiryHref="/contact" />
  </main>;
}
