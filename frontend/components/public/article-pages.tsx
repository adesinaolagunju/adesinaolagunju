import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import hljs from "highlight.js";
import { CopyLink, ReadingProgress } from "./article-interactions";
import { NewsletterSubscribePanel } from "./newsletter-panel";
import { safeMediaUrl } from "@/lib/career";
import { articleCanonical, getArticlePage, getReadingArticle, type Summary } from "@/lib/public-articles";

type Query = { page?: string | string[]; search?: string | string[]; category?: string | string[]; tag?: string | string[] };
function first(value: string | string[] | undefined) { return (Array.isArray(value) ? value[0] : value ?? "").trim().slice(0, 150); }
function articleHref(slug: string) { return `/articles/${encodeURIComponent(slug)}`; }
function Card({ article, feature = false }: { article: Summary; feature?: boolean }) {
  const cover = safeMediaUrl(article.cover?.url);
  return <article className={`article-card${feature ? " article-card-feature" : ""}`}>
    {cover && article.cover && <Image src={cover} alt={article.cover.alt} width={article.cover.width}
      height={article.cover.height} sizes="(min-width: 800px) 40vw, 90vw" className="article-card-image" />}
    <div><p className="article-kicker">{feature ? "Featured story · " : ""}{article.category?.name}</p>
      <h2><Link href={articleHref(article.slug)}>{article.title}</Link></h2>
      <p>{article.excerpt}</p><p className="ds-muted text-sm">{new Date(article.published_at).toLocaleDateString("en-GB", { timeZone: "UTC", dateStyle: "long" })} · {article.reading_time} min read</p>
    </div>
  </article>;
}

export async function ArticleListing({ query, kind, slug }: { query: Query; kind?: "category" | "tag"; slug?: string }) {
  const params = new URLSearchParams();
  for (const key of ["page", "search", "category", "tag"] as const) {
    const value = first(query[key]);
    if (value && !(kind && (key === "category" || key === "tag"))) params.set(key, value);
  }
  const path = kind && slug ? `/${kind}/${encodeURIComponent(slug)}` : "";
  const data = await getArticlePage(path, params);
  if (!data) {
    if (kind || params.has("page")) notFound();
    return <main id="main-content" className="ds-container py-20"><h1>Articles</h1><p>No approved articles are available right now.</p></main>;
  }
  const archive = kind === "category" ? data.categories.find((x) => x.slug === slug)?.name :
    kind === "tag" ? data.tags.find((x) => x.slug === slug)?.name : undefined;
  const route = kind && slug ? `/articles/${kind}/${encodeURIComponent(slug)}` : "/articles";
  const pageLink = (page: number) => { const next = new URLSearchParams(params); next.set("page", String(page)); return `${route}?${next}`; };
  const [feature, ...rest] = data.results;
  const useFeature = !kind && data.page === 1 && !params.has("search") && !params.has("category") && !params.has("tag") && feature?.featured;
  return <main id="main-content" tabIndex={-1} className="ds-container article-list-page">
    <header><p className="article-kicker">Writing</p><h1>{archive ? `${kind === "tag" ? "Tag" : "Category"}: ${archive}` : "Articles"}</h1>
      <p className="editorial">Essays, ideas and notes.</p></header>
    <section className="article-filters" aria-label="Filter articles">
      <form action={route}><label className="ds-label">Search articles<input className="ds-input" type="search" name="search" defaultValue={first(query.search)} maxLength={150} /></label>
        <button className="ds-button ds-button-primary">Search</button></form>
      <nav aria-label="Article categories"><Link href="/articles">All articles</Link>{data.categories.map((c) => <Link key={c.slug} href={`/articles/category/${encodeURIComponent(c.slug)}`}>{c.name}</Link>)}</nav>
      <nav aria-label="Article tags">{data.tags.map((t) => <Link key={t.slug} href={`/articles/tag/${encodeURIComponent(t.slug)}`}>#{t.name}</Link>)}</nav>
    </section>
    {useFeature && <Card article={feature} feature />}
    <div className="article-grid">{(useFeature ? rest : data.results).map((article) => <Card key={article.slug} article={article} />)}</div>
    {!data.results.length && <p>No public articles match these filters.</p>}
    <NewsletterSubscribePanel id="newsletter-articles" compact heading="Keep reading"
      description="Get new essays and notes delivered when they are published." />
    <nav className="article-pagination" aria-label="Article pagination">{data.page > 1 && <Link href={pageLink(data.page - 1)}>Previous</Link>}
      <span>Page {data.page} of {data.pages}</span>{data.page < data.pages && <Link href={pageLink(data.page + 1)}>Next</Link>}</nav>
  </main>;
}

function highlighted(html: string): string {
  return html.replace(/<\/?h1(?=[\s>])/g, (tag) => tag.replace("h1", "h2")).replace(/<pre><code class="language-([a-zA-Z0-9+#._-]+)">([\s\S]*?)<\/code><\/pre>/g, (match, language: string, code: string) => {
    if (!hljs.getLanguage(language)) return match;
    const plain = code.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
    return `<pre><code class="hljs language-${language}">${hljs.highlight(plain, { language, ignoreIllegals: true }).value}</code></pre>`;
  });
}

export async function ArticleDetail({ slug }: { slug: string }) {
  const article = await getReadingArticle(slug);
  if (!article) notFound();
  const headings = article.headings as { level: number; text: string; id: string }[];
  const cover = safeMediaUrl(article.cover?.url);
  const canonical = typeof article.seo.canonical_url === "string" && article.seo.canonical_url
    ? article.seo.canonical_url : articleCanonical(article.slug);
  return <main id="main-content" tabIndex={-1} className="ds-container article-reading">
    <ReadingProgress /><Link className="ds-link" href="/articles">← All articles</Link>
    <article><header className="article-header"><p className="article-kicker">{article.category?.name}</p><h1>{article.title}</h1>
      {article.subtitle && <p className="article-subtitle">{article.subtitle}</p>}
      <p className="ds-muted">By {article.author} · <time dateTime={article.published_at}>{new Date(article.published_at).toLocaleDateString("en-GB", { timeZone: "UTC", dateStyle: "long" })}</time> · {article.reading_time} min read</p>
      <CopyLink url={canonical} />
    </header>
    {cover && article.cover && <figure className="article-hero-image"><Image src={cover} alt={article.cover.alt} width={article.cover.width} height={article.cover.height} priority />
      {(article.cover.caption || article.cover.credit) && <figcaption>{[article.cover.caption, article.cover.credit].filter(Boolean).join(" · ")}</figcaption>}</figure>}
    <div className="article-layout"><div className="article-main">
      {headings.length > 0 && <details className="article-toc-mobile"><summary>On this page</summary><Toc headings={headings} /></details>}
      <div id="article-text" className="article-prose" dangerouslySetInnerHTML={{ __html: highlighted(article.safe_html) }} />
      {article.references.length > 0 && <section className="article-references"><h2>References</h2><ol>{article.references.map((r, i) =>
        <li key={i}>{r.url ? <a href={r.url} rel="noopener noreferrer" target="_blank">{r.label}</a> : r.label}{r.note && ` — ${r.note}`}</li>)}</ol></section>}
      <aside className="article-author"><h2>About the author</h2><p>{article.author}</p></aside>
      <div className="article-tags">{article.tags.map((tag) => <Link key={tag.slug} href={`/articles/tag/${encodeURIComponent(tag.slug)}`}>#{tag.name}</Link>)}</div>
    </div>{headings.length > 0 && <aside className="article-toc-desktop"><h2>On this page</h2><Toc headings={headings} /></aside>}</div>
    </article>
    {article.related.length > 0 && <section className="article-related"><h2>Related articles</h2><div className="article-grid">{article.related.map((item) => <Card key={item.slug} article={item} />)}</div></section>}
    <NewsletterSubscribePanel id="newsletter-article-detail" compact heading="Continue the conversation"
      description="Occasional letters on technology, history, entrepreneurship and leadership." />
  </main>;
}

function Toc({ headings }: { headings: { level: number; text: string; id: string }[] }) {
  return <nav aria-label="Table of contents"><ol>{headings.map((heading) => <li key={heading.id} className={heading.level === 3 ? "toc-subheading" : ""}><a href={`#${heading.id}`}>{heading.text}</a></li>)}</ol></nav>;
}
