import { publicName, routeDescription, cardImage, coverImage, feedAlternates } from "@/lib/seo";
import type { Metadata } from "next";
import { ArticleDetail } from "@/components/public/article-pages";
import { articleCanonical, getArticleIndex, getReadingArticle, getReadingArticleMetadata } from "@/lib/public-articles";
import { articleUpdatedAt } from "@/lib/article-dates";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { staticParams } from "@/lib/static-params";
import { safeMediaUrl } from "@/lib/career";
import { JsonLd } from "@/components/public/json-ld";
import { blogPostingNode, breadcrumbNode } from "@/lib/structured-data";
import { structuredOrigin } from "@/lib/seo";
import { canonical } from "@/lib/seo";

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
  const image = coverUrl && article.cover ? coverImage(coverUrl, article.cover.alt) : cardImage("insights", article.slug, title);
  return { title, description, alternates: { canonical: url, types: feedAlternates("") },
    openGraph: { type: "article", title, description, url, images: [image], publishedTime: article.published_at ?? undefined,
      modifiedTime: articleUpdatedAt(article) ?? undefined, authors: [article.author], section: article.topic?.name, tags: article.tags.map((tag) => tag.name) },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
    robots: seo.noindex === true ? { index: false, follow: true } : undefined };
}

export default async function Page({ params }: Props) {
  const slug = (await params).slug;
  const article = optionalPublic(await readPublicOrUnavailable(getReadingArticle(slug)));
  const url = article && typeof article.seo.canonical_url === "string" && article.seo.canonical_url
    ? article.seo.canonical_url : articleCanonical(slug);
  const origin = structuredOrigin();
  // BlogPosting (the image is the cover when there is one, else the generated card: the same as the page's og:image).
  const coverUrl = article ? safeMediaUrl(article.cover?.url) : null;
  const image = article && coverUrl && article.cover ? coverImage(coverUrl, article.cover.alt)
    : article ? cardImage("insights", article.slug, article.title) : null;
  const words = article ? article.plain_text.trim().split(/\s+/).filter(Boolean).length : 0;
  const posting = article && origin ? blogPostingNode({
    origin, url, headline: typeof article.seo.meta_title === "string" && article.seo.meta_title ? article.seo.meta_title : article.title,
    description: (typeof article.seo.meta_description === "string" && article.seo.meta_description) || article.excerpt,
    image: image?.url, imageWidth: image?.width, imageHeight: image?.height,
    datePublished: article.published_at || null, dateModified: article.updated_at || null,
    authorName: article.author, topic: article.topic?.name ?? null, tags: article.tags.map((tag) => tag.name),
    wordCount: words,
  }) : null;
  const trail = article && origin ? breadcrumbNode([{ name: "Home", url: canonical("/") }, { name: "Insights", url: canonical("/insights") },
    { name: article.title, url }]) : null;
  return <>{posting && <JsonLd value={posting} />}
    {trail && <JsonLd value={trail} />}<ArticleDetail slug={slug} /></>;
}
