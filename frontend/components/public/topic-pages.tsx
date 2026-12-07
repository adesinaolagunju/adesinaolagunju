import { Breadcrumbs } from "@/components/public/breadcrumbs";
import Link from "next/link";
import { InsightsCard } from "@/components/public/insights-card";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { getArticleIndex } from "@/lib/public-articles";
import { readPublicOrUnavailable } from "@/lib/public-fetch";

/**
 * A topic (the Category model) and its published articles. Filtering the cached Insights index on the server
 * keeps the page free of request parameters, so it prerenders.
 */
export async function TopicPage({ slug }: { slug: string }) {
  const result = await readPublicOrUnavailable(getArticleIndex());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/insights" parentLabel="Insights" />;
  const topic = result.data.topics.find((item) => item.slug === slug);
  if (!topic) return <PublicNotFound parentHref="/insights" parentLabel="Insights" />;
  const articles = result.data.results.filter((article) => article.topic?.slug === slug);
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-16 sm:py-24">
    <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Insights", href: "/insights" }, { label: topic.name }]} />
    <Link className="ds-link text-sm" href="/insights">← Insights</Link>
    <header className="insights-intro mt-10">
      <p className="ds-muted">Topic</p>
      <h1 className="mt-3">{topic.name}</h1>
      {topic.description && <p className="insights-intro-text mt-4">{topic.description}</p>}
      <p className="ds-muted mt-3 text-sm">{articles.length} published article{articles.length === 1 ? "" : "s"}.</p>
    </header>
    {articles.length === 0 ? <p className="ds-muted mt-10">No articles are published in this topic yet.</p> :
      <ol className="insight-list mt-10">{articles.map((article) => <li key={article.slug}><InsightsCard article={article} /></li>)}</ol>}
  </main>;
}

/** A tag page. Thin content, so it is kept out of search (noindex, follow) by its metadata. */
export async function TagPage({ slug }: { slug: string }) {
  const result = await readPublicOrUnavailable(getArticleIndex());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/insights" parentLabel="Insights" />;
  const tag = result.data.tags.find((item) => item.slug === slug);
  if (!tag) return <PublicNotFound parentHref="/insights" parentLabel="Insights" />;
  const articles = result.data.results.filter((article) => article.tags.some((item) => item.slug === slug));
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-16 sm:py-24">
    <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Insights", href: "/insights" }, { label: tag.name }]} />
    <Link className="ds-link text-sm" href="/insights">← Insights</Link>
    <header className="insights-intro mt-10">
      <p className="ds-muted">Tag</p>
      <h1 className="mt-3">{tag.name}</h1>
      <p className="ds-muted mt-3 text-sm">{articles.length} published article{articles.length === 1 ? "" : "s"}.</p>
    </header>
    {articles.length === 0 ? <p className="ds-muted mt-10">No articles carry this tag yet.</p> :
      <ol className="insight-list mt-10">{articles.map((article) => <li key={article.slug}><InsightsCard article={article} /></li>)}</ol>}
  </main>;
}
