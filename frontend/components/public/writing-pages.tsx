import Image from "next/image";
import Link from "next/link";
import { safeMediaUrl } from "@/lib/career";
import type { PublicWriting } from "@/lib/public-writing";
import { NAVIGATION } from "@/lib/public-site";
import type { WritingQuery } from "@/lib/public-writing";

function writingHref(query: WritingQuery, patch: Partial<WritingQuery>): string {
  const next: WritingQuery = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.category) params.set("category", next.category);
  if (next.tag) params.set("tag", next.tag);
  if (next.search) params.set("search", next.search);
  const value = params.toString();
  return value ? `/writing?${value}` : "/writing";
}

function publishedLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date withheld";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

function WritingNav() {
  const links = NAVIGATION.filter((item) => item.key === "writing" || item.key === "portfolio");
  return <nav aria-label="Writing pages" className="career-nav">
    {links.map((item) => <Link key={item.key} className="ds-link text-sm" href={item.href}>{item.label}</Link>)}
  </nav>;
}

function Chip({ label, href, active }: { label: string; href: string; active: boolean }) {
  return <Link className={`portfolio-chip ${active ? "is-active" : ""}`} href={href} aria-current={active ? "page" : undefined}>{label}</Link>;
}

export function WritingContent({ data, query }: { data: PublicWriting; query: WritingQuery }) {
  const allHref = writingHref(query, { category: "", tag: "" });
  const countLabel = `${data.article_count} public article${data.article_count === 1 ? "" : "s"}. Drafts and private notes are never listed here.`;
  return <>
    <WritingNav />
    <header className="portfolio-hero mt-10">
      <p className="ds-muted text-xs font-bold uppercase tracking-[.18em]">Writing</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">Essays and notes</h1>
      {data.headline && <p className="editorial ds-muted mt-4 text-xl">{data.headline}</p>}
      <p className="ds-muted mt-3 text-sm">{countLabel}</p>
      <Link className="ds-link mt-3 inline-block" href="/articles">Explore all articles</Link>
    </header>
    <section aria-label="Filter articles" className="portfolio-filters mt-12">
      <form action="/writing" method="get" className="portfolio-filter-row">
        {query.category && <input type="hidden" name="category" value={query.category} />}
        {query.tag && <input type="hidden" name="tag" value={query.tag} />}
        <label className="ds-label">Search<input className="ds-input" type="search" name="search" defaultValue={query.search} placeholder="Title or excerpt" maxLength={150} /></label>
        <button type="submit" className="ds-button ds-button-primary">Apply</button>
      </form>
      <div className="portfolio-filter-row"><span className="portfolio-filter-label">Category</span>
        <Chip label="All" href={allHref} active={!query.category} />
        {data.categories.map((category) => <Chip key={category.slug} label={category.name}
          href={writingHref(query, { category: category.slug, tag: "" })} active={query.category === category.slug} />)}
      </div>
      <div className="portfolio-filter-row"><span className="portfolio-filter-label">Tag</span>
        <Chip label="All" href={writingHref(query, { tag: "" })} active={!query.tag} />
        {data.tags.map((tag) => <Chip key={tag.slug} label={tag.name}
          href={writingHref(query, { tag: tag.slug, category: "" })} active={query.tag === tag.slug} />)}
      </div>
    </section>
    {data.articles.length === 0 ? <p className="ds-muted mt-10">No public articles match these filters.</p> : <div className="writing-grid mt-10">
      {data.articles.map((article) => {
        const cover = safeMediaUrl(article.cover?.url);
        return <article key={article.slug} className={`writing-card ds-card ${article.featured ? "is-featured" : ""}`}>
          {cover && article.cover ? <Image className="writing-cover" src={cover} alt={article.cover.alt}
            width={Math.min(article.cover.width, 1200)} height={Math.min(article.cover.height, 800)} sizes="(min-width: 1024px) 30vw, 90vw" /> :
            <div className="writing-cover-empty" aria-label="Cover withheld">Cover withheld</div>}
          <div className="writing-card-body">
            {article.featured && <p className="ds-muted text-xs font-bold uppercase tracking-[.14em]">Featured</p>}
            <h2 className="text-xl font-semibold"><Link className="ds-link" href={`/articles/${encodeURIComponent(article.slug)}`}>{article.title}</Link></h2>
            {article.subtitle && <p className="ds-muted mt-1 text-sm">{article.subtitle}</p>}
            <p className="ds-muted mt-3 text-sm">{article.excerpt || "No summary provided."}</p>
            <p className="ds-muted mt-4 text-xs">{article.category?.name ?? "Uncategorised"} · {publishedLabel(article.published_at)} · {article.reading_time} min read</p>
            {!!article.tags.length && <p className="ds-muted mt-1 text-xs">Tags: {article.tags.map((tag) => tag.name).join(", ")}</p>}
          </div>
        </article>;
      })}
    </div>}
  </>;
}
