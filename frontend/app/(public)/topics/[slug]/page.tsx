import { breadcrumbNode, collectionPageNode } from "@/lib/structured-data";
import { JsonLd } from "@/components/public/json-ld";
import { publicName, routeDescription, cardImage } from "@/lib/seo";
import { TopicPage } from "@/components/public/topic-pages";
import { getArticleIndex, getArticleIndexMetadata } from "@/lib/public-articles";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { canonical, pageMetadata, structuredOrigin } from "@/lib/seo";
import { staticParams } from "@/lib/static-params";

export const instant = false;

export async function generateStaticParams() {
  // Never throws: a failed read prebuilds nothing and the pages render on request.
  const result = await readPublicOrUnavailable(getArticleIndex());
  if (!result.ok) return staticParams([]);
  return staticParams(result.data.topics.map((topic) => topic.slug));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  // Never throws: see getReadingArticleMetadata (phase 4b).
  const result = await getArticleIndexMetadata();
  if (!result.ok) return "unavailable" in result ? { title: "Topic" } : { title: "Topic not found", robots: { index: false } };
  const topic = result.data.topics.find((item) => item.slug === slug);
  if (!topic) return { title: "Topic not found", robots: { index: false } };
  const name = await publicName();
  return pageMetadata(topic.name, `/topics/${encodeURIComponent(slug)}`, routeDescription([topic.description, `Articles about ${topic.name} from ${name}.`], name), cardImage("topics", slug, topic.name));
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const origin = structuredOrigin();
  const index = optionalPublic(await readPublicOrUnavailable(getArticleIndex()));
  const topic = index?.topics.find((item) => item.slug === slug) ?? null;
  const articles = index?.results.filter((item) => item.topic?.slug === slug) ?? [];
  const collection = origin && topic ? collectionPageNode({
    origin, path: `/topics/${encodeURIComponent(slug)}`, name: topic.name,
    description: topic.description || `Articles about ${topic.name}.`,
    items: articles.map((item) => ({ url: canonical(`/insights/${encodeURIComponent(item.slug)}`), name: item.title })),
  }) : null;
  const trail = origin && topic ? breadcrumbNode([{ name: "Home", url: canonical("/") }, { name: "Insights", url: canonical("/insights") },
    { name: topic.name, url: canonical(`/topics/${encodeURIComponent(slug)}`) }]) : null;
  return <>{collection && <JsonLd value={collection} />}{trail && <JsonLd value={trail} />}<TopicPage slug={slug} /></>;
}
