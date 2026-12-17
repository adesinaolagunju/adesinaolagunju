import Image from "next/image";
import Link from "next/link";
import { safeMediaUrl } from "@/lib/career";
import { workTypeLabel } from "@/lib/portfolio";
import { BadgeCheck } from "lucide-react";
import { LAUNCH_LAYOUT, type HomeArticle, type HomeBlock, type HomeCard, type HomeImage, type HomeInitiative, type HomeProject, type Homepage } from "@/lib/public-home";
import type { PublicSocialLink } from "@/lib/public-site";
import { SocialIconRow, channelsFor } from "./social-icons";
import { makeCopy, type Copy } from "@/lib/site-copy";
import type { Testimonial } from "@/lib/testimonials";
import type { Stat } from "@/lib/extras";
import { TestimonialCard } from "./testimonials";

/** A button or text link whose target the owner may set to an internal path or an external address. */
function CopyLink({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  return href.startsWith("/") ? <Link href={href} className={className}>{children}</Link> : <a href={href} className={className}>{children}</a>;
}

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
function Hero({ data, socialLinks, copy }: { data: Homepage; socialLinks: PublicSocialLink[]; copy: Copy }) {
  const portrait = data.portrait && safeMediaUrl(data.portrait.url) ? data.portrait : null;
  const initials = data.name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return <section className="home-hero" aria-labelledby="home-name">
    <div className="home-hero-inner ds-container">
      <div className="home-hero-copy">
        <h1 id="home-name">{data.name}</h1>
        {data.brand_statement.length > 0 && <p className="home-statement">{data.brand_statement.map((line) => <span key={line} className="home-statement-line">{line}</span>)}</p>}
        {data.bio && <p className="home-intro">{data.bio}</p>}
        <div className="home-actions">
          <CopyLink href={copy("home.hero.primary_href")} className="home-button-gold">{copy("home.hero.primary_label")}</CopyLink>
          <CopyLink href={copy("home.hero.secondary_href")} className="home-outline">{copy("home.hero.secondary_label")}</CopyLink>
          <CopyLink href={copy("home.hero.tertiary_href")} className="home-text-link">{copy("home.hero.tertiary_label")}</CopyLink>
        </div>
        {/* Phase R2: the social links the owner placed in the hero ("Show in hero" in the Studio). */}
        <SocialIconRow channels={channelsFor("hero", socialLinks)} label="Find me on" className="is-on-primary" />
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

/** The heading row of a block: its title, an optional intro line, and an optional "see all" link. */
function BlockHead({ id, block, more }: { id: string; block: HomeBlock; more?: { href: string; label: string } }) {
  const heading = <h2 id={id}>{block.title}</h2>;
  return <>
    {more ? <div className="home-section-head">{heading}<Link href={more.href} className="home-text-link">{more.label}</Link></div> : heading}
    {block.intro && <p className="home-section-intro">{block.intro}</p>}
  </>;
}

function Pillars({ block, items }: { block: HomeBlock; items: { title: string; body: string }[] }) {
  if (!items.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-pillars">
    <BlockHead id="home-pillars" block={block} />
    <div className="home-pillar-grid">{items.map((item) => <div key={item.title}>
      <h3>{item.title}</h3>{item.body && <p>{item.body}</p>}
    </div>)}</div>
  </section>;
}

function SelectedWork({ block, items, copy }: { block: HomeBlock; items: HomeProject[]; copy: Copy }) {
  if (!items.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-work">
    <BlockHead id="home-work" block={block} />
    <div className="home-work-rows">{items.map((item, index) => <article key={item.slug} className={`home-work-row${index % 2 ? " is-reversed" : ""}`}>
      <div className="home-work-image">{item.image
        ? <Photo image={item.image} sizes="(min-width: 768px) 58vw, 100vw" />
        : <span className="home-work-empty">Screenshot withheld</span>}</div>
      <div className="home-work-text">
        {item.work_type && <span className="career-badge">{workTypeLabel(item.work_type)}</span>}
        <h3><Link href={`/work/${encodeURIComponent(item.slug)}`}>{item.title}</Link></h3>
        {item.description && <p>{item.description}</p>}
        <Link href={`/work/${encodeURIComponent(item.slug)}`} className="home-text-link">{copy("home.work.read_more")}</Link>
      </div>
    </article>)}</div>
  </section>;
}

function Journey({ block, bio, milestones, copy }: { block: HomeBlock; bio: string; milestones: Homepage["milestones"]; copy: Copy }) {
  if (!bio && !milestones.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-journey">
    <BlockHead id="home-journey" block={block} />
    {bio && <p className="home-journey-excerpt">{bio}</p>}
    {milestones.length > 0 && <ol className="home-timeline">{milestones.map((item, index) => <li key={`${item.title}-${index}`}>
      {item.year && <span className="home-timeline-year">{item.year}</span>}
      <h3>{item.title}</h3>{item.body && <p>{item.body}</p>}
    </li>)}</ol>}
    <Link href="/about#story" className="home-text-link">{copy("home.journey.read_more")}</Link>
  </section>;
}

function LatestInsights({ block, items }: { block: HomeBlock; items: HomeArticle[] }) {
  if (!items.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-insights">
    <BlockHead id="home-insights" block={block} more={{ href: "/insights", label: "All insights" }} />
    <ul className="home-article-list">{items.map((item) => <li key={item.slug}>
      <h3><Link href={`/insights/${encodeURIComponent(item.slug)}`} className="editorial-title">{item.title}</Link></h3>
      {item.description && <p>{item.description}</p>}
      <p className="home-article-meta">{articleMeta(item)}</p>
    </li>)}</ul>
  </section>;
}

function Initiatives({ block, items, programmes }: { block: HomeBlock; items: HomeInitiative[]; programmes: HomeCard[] }) {
  if (!items.length && !programmes.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-initiatives">
    <BlockHead id="home-initiatives" block={block} more={{ href: "/initiatives", label: "All initiatives" }} />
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

/** Phase R5: services as cards, each opening its place on /services. */
function Services({ block, items }: { block: HomeBlock; items: Homepage["services"] }) {
  if (!items.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-services">
    <BlockHead id="home-services" block={block} more={{ href: "/services", label: "All services" }} />
    <ul className="home-card-grid">{items.map((item) => <li key={item.slug} className="home-card">
      {item.available && <span className="home-card-flag">Available</span>}
      <h3><Link href={`/services#service-${encodeURIComponent(item.slug)}`}>{item.title}</Link></h3>
      {item.description && <p>{item.description}</p>}
    </li>)}</ul>
  </section>;
}

/** Phase R5: skill groups with their skills as chips (featured skills first). */
function Skills({ block, groups }: { block: HomeBlock; groups: Homepage["skill_groups"] }) {
  if (!groups.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-skills">
    <BlockHead id="home-skills" block={block} more={{ href: "/experience", label: "Full experience" }} />
    <div className="home-skill-groups">{groups.map((group) => <div key={group.name} className="home-skill-group">
      <h3>{group.name}</h3>
      <ul className="home-chip-list">{group.skills.map((skill) => <li key={skill} className="home-chip">{skill}</li>)}</ul>
    </div>)}</div>
  </section>;
}

/** Phase R5: the latest certificates with their image, issuer, year and a verified mark. */
function Certifications({ block, items }: { block: HomeBlock; items: Homepage["credentials"] }) {
  if (!items.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-certifications">
    <BlockHead id="home-certifications" block={block} more={{ href: "/experience", label: "All certifications" }} />
    <ul className="home-card-grid is-compact">{items.map((item) => <li key={item.slug} className="home-card home-certificate">
      {item.image && <div className="home-certificate-image"><Photo image={item.image} sizes="(min-width: 768px) 25vw, 50vw" /></div>}
      <h3>{item.title}</h3>
      <p className="home-article-meta">{[item.issuer, item.year].filter(Boolean).join(" · ")}</p>
      {item.verified && <p className="home-verified"><BadgeCheck aria-hidden="true" size={16} />Verified</p>}
    </li>)}</ul>
  </section>;
}

/** Phase R5: a strip of photographs, each opening its own page. */
function GalleryStrip({ block, items }: { block: HomeBlock; items: HomeCard[] }) {
  const photos = items.filter((item) => item.image);
  if (!photos.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-gallery">
    <BlockHead id="home-gallery" block={block} more={{ href: "/gallery", label: "Open the gallery" }} />
    <ul className="home-gallery-strip">{photos.map((item) => <li key={item.slug}>
      <Link href={`/gallery/${encodeURIComponent(item.slug)}`} className="home-gallery-tile" aria-label={item.title}>
        <Photo image={item.image!} sizes="(min-width: 768px) 20vw, 45vw" />
      </Link>
    </li>)}</ul>
  </section>;
}

/** Phase R10 part 2: a band of numbers ("120+ students taught"). Verified facts only, entered by the owner. */
function StatsBand({ block, items }: { block: HomeBlock; items: Stat[] }) {
  if (!items.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-stats">
    <BlockHead id="home-stats" block={block} />
    <dl className="home-stats">{items.map((item) => <div key={`${item.value}-${item.label}`} className="home-stat">
      <dt className="home-stat-label">{item.label}</dt>
      <dd className="home-stat-value">{item.value}{item.suffix && <span className="home-stat-suffix">{item.suffix}</span>}</dd>
    </div>)}</dl>
  </section>;
}

/** Phase R10: quotes from clients, colleagues and students (featured first). */
function Testimonials({ block, items }: { block: HomeBlock; items: Testimonial[] }) {
  if (!items.length) return null;
  return <section className="home-section ds-container" aria-labelledby="home-testimonials">
    <BlockHead id="home-testimonials" block={block} />
    <div className="testimonial-grid">{items.map((item) => <TestimonialCard key={item.slug || item.author_name} item={item} />)}</div>
  </section>;
}

function Closing({ block, text, enquiryHref, copy }: { block: HomeBlock; text: string; enquiryHref: string; copy: Copy }) {
  return <section className="home-closing" aria-labelledby="home-closing-heading">
    <div className="ds-container home-closing-inner">
      <h2 id="home-closing-heading">{block.title || text || DEFAULT_INVITATION}</h2>
      {block.intro && <p className="home-closing-intro">{block.intro}</p>}
      <div className="home-actions">
        <CopyLink href={copy("home.closing.primary_href")} className="home-button-gold">{copy("home.closing.primary_label")}</CopyLink>
        <Link href={enquiryHref || "/contact"} className="home-outline">{copy("home.closing.secondary_label")}</Link>
      </div>
    </div>
  </section>;
}

function Block({ block, data, copy }: { block: HomeBlock; data: Homepage; copy: Copy }) {
  const limit = block.limit ?? 3;
  switch (block.kind) {
    case "highlights": return <CredibilityStrip items={data.highlights} />;
    case "pillars": return <Pillars block={block} items={data.pillars} />;
    case "featured_work": return <SelectedWork block={block} items={data.projects.slice(0, limit)} copy={copy} />;
    case "journey": return <Journey block={block} bio={data.story_excerpt} milestones={data.milestones.slice(0, limit)} copy={copy} />;
    case "insights": return <LatestInsights block={block} items={data.articles.slice(0, limit)} />;
    case "initiatives": return <Initiatives block={block} items={data.initiatives.slice(0, limit)} programmes={data.programmes.slice(0, Math.min(2, limit))} />;
    case "services": return <Services block={block} items={data.services} />;
    case "skills": return <Skills block={block} groups={data.skill_groups} />;
    case "certifications": return <Certifications block={block} items={data.credentials} />;
    case "gallery": return <GalleryStrip block={block} items={data.gallery} />;
    case "stats": return <StatsBand block={block} items={(data.stats ?? []).slice(0, limit)} />;
    case "testimonials": return <Testimonials block={block} items={(data.testimonials ?? []).slice(0, limit)} />;
    case "closing": return <Closing block={block} text={data.closing_invitation} enquiryHref="/contact" copy={copy} />;
    default: return null;
  }
}

/** The hero, then the blocks in the order chosen in Studio ▸ Site ▸ Home page (the launch order when none is saved). */
export function HomepageContent({ data, socialLinks = [], copy = makeCopy() }: { data: Homepage; socialLinks?: PublicSocialLink[]; copy?: Copy }) {
  const layout = Array.isArray(data.layout) ? data.layout : LAUNCH_LAYOUT;
  return <main id="main-content" tabIndex={-1} className="home">
    <Hero data={data} socialLinks={socialLinks} copy={copy} />
    {layout.map((block) => <Block key={block.kind} block={block} data={data} copy={copy} />)}
  </main>;
}
