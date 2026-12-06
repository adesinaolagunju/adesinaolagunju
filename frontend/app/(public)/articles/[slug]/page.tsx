import { staticSlugParams } from "@/lib/discovery";
import type { Metadata } from "next";
import { ArticleDetail } from "@/components/public/article-pages";
import { articleCanonical, getReadingArticle } from "@/lib/public-articles";
import { optionalPublic, readPublic } from "@/lib/public-fetch";
import { safeMediaUrl } from "@/lib/career";
import { JsonLd } from "@/components/public/json-ld";
import { canonical, getStructuredIdentity } from "@/lib/seo";

export const instant = false;
export async function generateStaticParams() {
  // Known published items are prerendered; unknown slugs still render on request.
  return staticSlugParams("article");
}


type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await readPublic(getReadingArticle((await params).slug));
  if (!result.ok) return { title: "Article not found", robots: { index: false } };
  const article = result.data;
  const seo = article.seo;
  const title = typeof seo.meta_title === "string" && seo.meta_title ? seo.meta_title : article.title;
  const description = typeof seo.meta_description === "string" && seo.meta_description ? seo.meta_description : article.excerpt;
  const url = typeof seo.canonical_url === "string" && seo.canonical_url ? seo.canonical_url : articleCanonical(article.slug);
  const image = safeMediaUrl(article.cover?.url);
  return { title, description, alternates: { canonical: url },
    openGraph: { type: "article", title, description, url, publishedTime: article.published_at,
      ...(image && article.cover ? { images: [{ url: image, width: article.cover.width, height: article.cover.height, alt: article.cover.alt }] } : {}) },
    twitter: { card: image ? "summary_large_image" : "summary", title, description, ...(image ? { images: [image] } : {}) },
    robots: seo.noindex === true ? { index: false, follow: true } : undefined };
}
export default async function Page({ params }: Props) {
  const slug = (await params).slug;
  const article = optionalPublic(await readPublic(getReadingArticle(slug)));
  const identity = optionalPublic(await readPublic(getStructuredIdentity()));
  const url = article && typeof article.seo.canonical_url === "string" && article.seo.canonical_url
    ? article.seo.canonical_url : articleCanonical(slug);
  const image = article ? safeMediaUrl(article.cover?.url) : null;
  return <>{article && <JsonLd value={{ "@context": "https://schema.org", "@type": "Article", "@id": url,
    headline: article.title, description: article.excerpt, url, datePublished: article.published_at,
    author: identity && article.author === identity.name
      ? { "@type": "Person", "@id": `${canonical("/profile")}#person` }
      : { "@type": "Person", name: article.author },
    ...(image ? { image } : {}), mainEntityOfPage: url }} />}
    {article && <JsonLd value={{ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: canonical("/") },
      { "@type": "ListItem", position: 2, name: "Articles", item: canonical("/articles") },
      { "@type": "ListItem", position: 3, name: article.title, item: url },
    ] }} />}<ArticleDetail slug={slug} /></>;
}
