import { publicName, routeDescription, cardImage, coverImage, feedAlternates } from "@/lib/seo";
import type { Metadata } from "next";
import { ArticleDetail } from "@/components/public/article-pages";
import { articleCanonical, getArticleIndex, getReadingArticle, getReadingArticleMetadata } from "@/lib/public-articles";
import { articleUpdatedAt } from "@/lib/article-dates";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { staticParams } from "@/lib/static-params";
import { safeMediaUrl } from "@/lib/career";
import { JsonLd } from "@/components/public/json-ld";
import { canonical, getStructuredIdentity } from "@/lib/seo";

export const instant = false;

export async function generateStaticParams() {
  // Never throws: a failed read prebuilds nothing and the pages render on request.
  const result = await readPublicOrUnavailable(getArticleIndex());
  if (!result.ok) return staticParams([]);
  return staticParams(result.data.results.map((article) => article.slug));
}

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  // Metadata reads never throw (see getReadingArticleMetadata): an outage must not stall this response.
  const result = await getReadingArticleMetadata((await params).slug);
  if (!result.ok) {
    // Unavailable: no robots directive, so a transient outage does not de-index the page.
    return "unavailable" in result ? { title: "Article" } : { title: "Article not found", robots: { index: false } };
  }
  const article = result.data;
  const seo = article.seo;
  const title = typeof seo.meta_title === "string" && seo.meta_title ? seo.meta_title : article.title;
  const name = await publicName();
  const description = routeDescription([typeof seo.meta_description === "string" && seo.meta_description ? seo.meta_description : article.excerpt, `${article.title}, an article by ${article.author} on ${name}.`], name);
  const url = typeof seo.canonical_url === "string" && seo.canonical_url ? seo.canonical_url : articleCanonical(article.slug);
  const coverUrl = safeMediaUrl(article.cover?.url);
  const image = coverUrl && article.cover ? coverImage(coverUrl, article.cover.alt) : cardImage(`/insights/${encodeURIComponent(article.slug)}`, title);
  return { title, description, alternates: { canonical: url, types: feedAlternates("") },
    openGraph: { type: "article", title, description, url, images: [image], publishedTime: article.published_at ?? undefined,
      modifiedTime: articleUpdatedAt(article) ?? undefined, authors: [article.author], section: article.topic?.name, tags: article.tags.map((tag) => tag.name) },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
    robots: seo.noindex === true ? { index: false, follow: true } : undefined };
}

export default async function Page({ params }: Props) {
  const slug = (await params).slug;
  const article = optionalPublic(await readPublicOrUnavailable(getReadingArticle(slug)));
  const identity = optionalPublic(await readPublicOrUnavailable(getStructuredIdentity()));
  const url = article && typeof article.seo.canonical_url === "string" && article.seo.canonical_url
    ? article.seo.canonical_url : articleCanonical(slug);
  const image = article ? safeMediaUrl(article.cover?.url) : null;
  return <>{article && <JsonLd value={{ "@context": "https://schema.org", "@type": "Article", "@id": url,
    headline: article.title, description: article.excerpt, url, datePublished: article.published_at,
    author: identity && article.author === identity.name
      ? { "@type": "Person", "@id": `${canonical("/about")}#person` }
      : { "@type": "Person", name: article.author },
    ...(image ? { image } : {}), mainEntityOfPage: url }} />}
    {article && <JsonLd value={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: canonical("/") },
      { "@type": "ListItem", position: 2, name: "Insights", item: canonical("/insights") },
      { "@type": "ListItem", position: 3, name: article.title, item: url },
    ] }} />}<ArticleDetail slug={slug} /></>;
}
