import { Breadcrumbs } from "@/components/public/breadcrumbs";
import Image from "next/image";
import Link from "next/link";
import hljs from "highlight.js";
import { CopyLink, ReadingProgress } from "./article-interactions";
import { InsightsCard } from "./insights-card";
import { BrandIcon, SocialIconRow, channelsFor } from "./social-icons";
import { platformInfo } from "@/lib/social-platforms";
import { monogram } from "@/lib/brand-icon";
import { getPublicSite } from "@/lib/public-site";
import { safeMediaUrl } from "@/lib/career";
import { articleCanonical, getReadingArticle, type ReadingArticle } from "@/lib/public-articles";
import { articleUpdatedAt } from "@/lib/article-dates";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { getHomepage } from "@/lib/public-home";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";

/** Share links (phase R7): plain links to each network's share page. No third-party scripts, nothing loads until clicked. */
function ShareLinks({ url, title }: { url: string; title: string }) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const targets = [
    { key: "x", label: "X", href: `https://x.com/intent/post?url=${u}&text=${t}` },
    { key: "linkedin", label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { key: "whatsapp", label: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}` },
    { key: "facebook", label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
  ];
  return <ul className="article-share-links" aria-label="Share this article">{targets.map((item) => <li key={item.key}>
    <a href={item.href} target="_blank" rel="noopener noreferrer" className="article-share-link">
      <BrandIcon icon={platformInfo(item.key).icon} size={18} /><span className="sr-only">Share on {item.label} (opens in a new tab)</span>
    </a>
  </li>)}</ul>;
}

async function siteOrNull() {
  try { const result = await getPublicSite(); return result.ok ? result.data : null; } catch { return null; }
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
  return <ArticleView article={result.data} />;
}

/**
 * The article page body (phase R9: shared by the public page and the Studio's side-by-side preview). The author box
 * reads the owner's portrait, headline and social links from the cached public reads.
 */
export async function ArticleView({ article }: { article: ReadingArticle }) {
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
  const site = await siteOrNull();
  const authorChannels = site ? channelsFor("hero", site.social_links) : [];
  const longDate = (value: string) => new Date(value).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
  return <main id="main-content" tabIndex={-1} className="ds-container article-reading">
    <ReadingProgress /><Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Insights", href: "/insights" }, { label: article.title }]} />
    <Link className="ds-link" href="/insights">← All articles</Link>
    <article><header className="article-header">
      {article.topic && <p><Link className="article-topic" href={`/topics/${encodeURIComponent(article.topic.slug)}`}>{article.topic.name}</Link></p>}
      <h1>{article.title}</h1>
      {article.subtitle && <p className="article-subtitle">{article.subtitle}</p>}
      <div className="article-meta-row">
        {authorPortrait
          ? <Image src={authorPortrait.src} alt="" width={48} height={48} sizes="48px" className="article-byline-avatar" />
          : <span className="article-byline-avatar is-initials" aria-hidden="true">{monogram(article.author)}</span>}
        <div>
          <p className="article-byline">By {article.author}</p>
          <p className="ds-muted text-sm"><time dateTime={article.published_at}>{longDate(article.published_at)}</time>, {article.reading_time} min read
            {updated && <> · Updated <time dateTime={updated}>{longDate(updated)}</time></>}</p>
        </div>
      </div>
      <div className="article-share-row"><CopyLink url={canonical} /><ShareLinks url={canonical} title={article.title} /></div>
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
        <div className="article-author-text">
          <h2>About the author</h2>
          <p className="article-author-name">{article.author}</p>
          {authorHome?.headline && <p className="ds-muted">{authorHome.headline}</p>}
          {authorChannels.length > 0 && <SocialIconRow channels={authorChannels} label={`${article.author} elsewhere`} className="article-author-social" />}
          <p><Link className="ds-link" href="/about">More about me</Link></p>
        </div>
      </aside>
      <div className="article-tags">{article.tags.map((tag) => <Link key={tag.slug} href={`/tags/${encodeURIComponent(tag.slug)}`}>#{tag.name}</Link>)}</div>
    </div>{headings.length > 0 && <aside className="article-toc-desktop"><h2>On this page</h2><Toc headings={headings} /></aside>}</div>
    </article>
    {article.related.length > 0 && <section className="article-related"><h2>Related articles</h2><ul className="insight-grid">{article.related.map((item) => <li key={item.slug}><InsightsCard article={item} heading="h3" /></li>)}</ul></section>}
  </main>;
}

function Toc({ headings }: { headings: { level: number; text: string; id: string }[] }) {
  return <nav aria-label="Table of contents"><ol>{headings.map((heading) => <li key={heading.id} className={heading.level === 3 ? "toc-subheading" : ""}><a href={`#${heading.id}`}>{heading.text}</a></li>)}</ol></nav>;
}
