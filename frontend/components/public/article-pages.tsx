import { Breadcrumbs } from "@/components/public/breadcrumbs";
import Image from "next/image";
import Link from "next/link";
import hljs from "highlight.js";
import { CopyLink, ReadingProgress } from "./article-interactions";
import { safeMediaUrl } from "@/lib/career";
import { articleCanonical, getReadingArticle, type Summary } from "@/lib/public-articles";
import { articleUpdatedAt } from "@/lib/article-dates";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { getHomepage } from "@/lib/public-home";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";

function articleHref(slug: string) { return `/insights/${encodeURIComponent(slug)}`; }
function Card({ article, feature = false }: { article: Summary; feature?: boolean }) {
  const cover = safeMediaUrl(article.cover?.url);
  return <article className={`article-card${feature ? " article-card-feature" : ""}`}>
    {cover && article.cover && <Image src={cover} alt={article.cover.alt} width={article.cover.width}
      height={article.cover.height} sizes="(min-width: 800px) 40vw, 90vw" className="article-card-image" />}
    <div><p className="ds-muted text-sm">{feature ? "Featured story" : ""}{feature && article.topic ? ", " : ""}{article.topic?.name}</p>
      <h2><Link href={articleHref(article.slug)}>{article.title}</Link></h2>
      <p>{article.excerpt}</p><p className="ds-muted text-sm">{new Date(article.published_at).toLocaleDateString("en-GB", { timeZone: "UTC", dateStyle: "long" })} · {article.reading_time} min read</p>
    </div>
  </article>;
}

/** Tables get a focusable scroll region (keyboard users can scroll them) with a name from the caption, or "Table". */
function withTableRegions(html: string): string {
  return html.replace(/<table(\s[^>]*)?>([\s\S]*?)<\/table>/g, (match, attributes: string | undefined, inner: string) => {
    const caption = /<caption[^>]*>([\s\S]*?)<\/caption>/.exec(inner)?.[1]?.replace(/<[^>]+>/g, "").trim();
    const label = (caption || "Table").replaceAll('"', "&quot;");
    return `<div class="article-table-scroll" role="region" tabindex="0" aria-label="${label}"><table${attributes ?? ""}>${inner}</table></div>`;
  });
}

function highlighted(html: string): string {
  return withTableRegions(html).replace(/<\/?h1(?=[\s>])/g, (tag) => tag.replace("h1", "h2")).replace(/<pre><code class="language-([a-zA-Z0-9+#._-]+)">([\s\S]*?)<\/code><\/pre>/g, (match, language: string, code: string) => {
    if (!hljs.getLanguage(language)) return match;
    const plain = code.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
    return `<pre><code class="hljs language-${language}">${hljs.highlight(plain, { language, ignoreIllegals: true }).value}</code></pre>`;
  });
}

export async function ArticleDetail({ slug }: { slug: string }) {
  const result = await readPublicOrUnavailable(getReadingArticle(slug));
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/insights" parentLabel="Insights" />;
  const article = result.data;
  const headings = article.headings as { level: number; text: string; id: string }[];
  const cover = safeMediaUrl(article.cover?.url);
  // The author box uses the owner's portrait and headline from the cached homepage read (no extra request per article).
  const authorHome = optionalPublic(await readPublicOrUnavailable(getHomepage()));
  const portraitSrc = authorHome?.portrait ? safeMediaUrl(authorHome.portrait.url) : null;
  const authorPortrait = portraitSrc && authorHome?.portrait
    ? { src: portraitSrc, alt: authorHome.portrait.alt, width: Math.min(authorHome.portrait.width, 384), height: Math.min(authorHome.portrait.height, 480) }
    : null;
  const canonical = typeof article.seo.canonical_url === "string" && article.seo.canonical_url
    ? article.seo.canonical_url : articleCanonical(article.slug);
  const updated = articleUpdatedAt(article);
  return <main id="main-content" tabIndex={-1} className="ds-container article-reading">
    <ReadingProgress /><Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Insights", href: "/insights" }, { label: article.title }]} />
    <Link className="ds-link" href="/insights">← All articles</Link>
    <article><header className="article-header"><p className="ds-muted text-sm">{article.topic ? <Link className="ds-link" href={`/topics/${encodeURIComponent(article.topic.slug)}`}>{article.topic.name}</Link> : null}</p><h1>{article.title}</h1>
      {article.subtitle && <p className="article-subtitle">{article.subtitle}</p>}
      <p className="article-byline">By {article.author}</p>
      <p className="ds-muted text-sm"><time dateTime={article.published_at}>{new Date(article.published_at).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })}</time>, {article.reading_time} min read</p>
      {updated && <p className="ds-muted text-sm">Updated <time dateTime={updated}>{new Date(updated).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })}</time></p>}
      <CopyLink url={canonical} />
    </header>
    {cover && article.cover && <figure className="article-hero-image"><Image src={cover} alt={article.cover.alt} width={article.cover.width} height={article.cover.height} sizes="(min-width: 1200px) 900px, 100vw" priority
      style={{ maxWidth: `${article.cover.width}px`, marginInline: "auto" }} />
      {(article.cover.caption || article.cover.credit) && <figcaption>{[article.cover.caption, article.cover.credit].filter(Boolean).join(" · ")}</figcaption>}</figure>}
    <div className="article-layout"><div className="article-main">
      {headings.length > 0 && <details className="article-toc-mobile"><summary>On this page</summary><Toc headings={headings} /></details>}
      <div id="article-text" className="article-prose" dangerouslySetInnerHTML={{ __html: highlighted(article.safe_html) }} />
      {article.references.length > 0 && <section className="article-references"><h2>References</h2><ol>{article.references.map((r, i) =>
        <li key={i}>{r.url ? <a href={r.url} rel="noopener noreferrer" target="_blank">{r.label}</a> : r.label}{r.note && ` — ${r.note}`}</li>)}</ol></section>}
      <aside className="article-author">
        {authorPortrait && <Image src={authorPortrait.src} alt={authorPortrait.alt} width={authorPortrait.width} height={authorPortrait.height}
          sizes="96px" className="article-author-portrait" />}
        <div>
          <h2>About the author</h2>
          <p>{article.author}{authorHome?.headline ? `, ${authorHome.headline}` : ""}</p>
          <Link className="ds-link" href="/about">More about me</Link>
        </div>
      </aside>
      <div className="article-tags">{article.tags.map((tag) => <Link key={tag.slug} href={`/tags/${encodeURIComponent(tag.slug)}`}>#{tag.name}</Link>)}</div>
    </div>{headings.length > 0 && <aside className="article-toc-desktop"><h2>On this page</h2><Toc headings={headings} /></aside>}</div>
    </article>
    {article.related.length > 0 && <section className="article-related"><h2>Related articles</h2><div className="article-grid">{article.related.map((item) => <Card key={item.slug} article={item} />)}</div></section>}
  </main>;
}

function Toc({ headings }: { headings: { level: number; text: string; id: string }[] }) {
  return <nav aria-label="Table of contents"><ol>{headings.map((heading) => <li key={heading.id} className={heading.level === 3 ? "toc-subheading" : ""}><a href={`#${heading.id}`}>{heading.text}</a></li>)}</ol></nav>;
}
