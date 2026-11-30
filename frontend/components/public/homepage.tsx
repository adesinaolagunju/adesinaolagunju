import Image from "next/image";
import Link from "next/link";
import { safeExternalUrl, safeMediaUrl } from "@/lib/career";
import type { HomeCard, HomeImage, Homepage } from "@/lib/public-home";
import { NewsletterSubscribePanel } from "./newsletter-panel";

function Photo({ image, priority = false }: { image: HomeImage; priority?: boolean }) {
  const src = safeMediaUrl(image.url);
  if (!src) return null;
  const x = Math.max(0, Math.min(1, image.focal_x));
  const y = Math.max(0, Math.min(1, image.focal_y));
  return <Image src={src} alt={image.alt} width={image.width} height={image.height}
    sizes="(min-width: 900px) 40vw, 90vw" priority={priority} fetchPriority={priority ? "high" : undefined}
    style={{ objectPosition: `${x * 100}% ${y * 100}%` }} />;
}

function FeatureList({ items, href, section }: { items: HomeCard[]; href: string; section: string }) {
  if (!items.length) return null;
  const id = `home-${section.toLowerCase().replaceAll(" ", "-")}`;
  return <section className="home-section" aria-labelledby={id}>
    <div className="home-section-heading"><h2 id={id}>{section}</h2><Link className="home-link" href={href}>View all <span className="sr-only">{section}</span> →</Link></div>
    <div className="home-feature-grid">{items.map((item) => <article className="home-feature" key={item.slug}>
      {item.image && <div className="home-feature-image"><Photo image={item.image} /></div>}
      <h3><Link href={`${href}/${encodeURIComponent(item.slug)}`}>{item.title}</Link></h3>
      {item.description && <p>{item.description}</p>}
    </article>)}</div>
  </section>;
}

export function HomepageContent({ data }: { data: Homepage }) {
  const enquiry = safeExternalUrl(data.enquiry_url);
  const portrait = data.portrait && safeMediaUrl(data.portrait.url) ? data.portrait : null;
  return <main id="main-content" tabIndex={-1} className="home">
    <section className={`home-hero ${portrait ? "has-portrait" : ""}`}>
      <div className="home-hero-copy"><p className="home-eyebrow">Welcome</p><h1>{data.name}</h1>
        {data.headline && <p className="home-headline">{data.headline}</p>}
        {data.bio && <p className="home-bio">{data.bio}</p>}
        {data.bio && <Link className="home-story-link" href="/about">Read the story →</Link>}
        <div className="home-actions">{data.projects.length > 0 && <Link href="/portfolio" className="home-button">Explore featured work</Link>}
          {enquiry && <a href={enquiry} target="_blank" rel="noopener noreferrer" className="home-outline">Get in touch</a>}</div>
      </div>
      {portrait && <div className="home-portrait"><Photo image={portrait} priority /></div>}
    </section>
    <div className="ds-container home-content">
      <FeatureList items={data.projects} href="/portfolio" section="Featured work" />
      <FeatureList items={data.articles} href="/articles" section="Latest writing" />
      {(data.initiatives.length > 0 || data.programmes.length > 0) && <section className="home-section" aria-labelledby="home-initiatives">
        <div className="home-section-heading"><h2 id="home-initiatives">Teaching and initiatives</h2><Link className="home-link" href="/initiatives">Explore initiatives →</Link></div>
        <div className="home-text-grid">{[...data.initiatives, ...data.programmes].map((item, i) => <article key={`${item.slug}-${i}`}>
          <h3>{item.title}</h3>{item.description && <p>{item.description}</p>}
          <Link className="home-link" href={i < data.initiatives.length ? "/initiatives" : "/teaching"}>Learn more →</Link>
        </article>)}</div></section>}
      {data.milestones.length > 0 && <section className="home-section" aria-labelledby="home-milestones"><div className="home-section-heading">
        <h2 id="home-milestones">Selected milestones</h2><Link className="home-link" href="/journey">Explore the journey →</Link></div>
        <ol className="home-milestones">{data.milestones.map((item, i) => <li key={i}>{item.year && <span>{item.year}</span>}<h3>{item.title}</h3>{item.body && <p>{item.body}</p>}</li>)}</ol>
      </section>}
      <FeatureList items={data.photos} href="/gallery" section="Selected gallery" />
      {data.philosophy && <section className="home-quote" aria-labelledby="home-philosophy"><h2 id="home-philosophy">{data.philosophy.title}</h2>
        <blockquote>{data.philosophy.body}</blockquote><Link className="home-link" href="/philosophy">Explore philosophy →</Link></section>}
      <NewsletterSubscribePanel id="newsletter-home" heading="Ideas in your inbox"
        description="Occasional essays on technology, African history and building useful things." />
      {enquiry && <section className="home-contact"><h2>Start a conversation</h2><a className="home-button" href={enquiry} target="_blank" rel="noopener noreferrer">Get in touch</a></section>}
    </div>
  </main>;
}
