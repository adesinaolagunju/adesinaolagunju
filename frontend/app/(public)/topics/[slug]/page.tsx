import { publicName, routeDescription, cardImage } from "@/lib/seo";
import { TopicPage } from "@/components/public/topic-pages";
import { getArticleIndex, getArticleIndexMetadata } from "@/lib/public-articles";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { pageMetadata } from "@/lib/seo";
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
  return pageMetadata(topic.name, `/topics/${encodeURIComponent(slug)}`, routeDescription([topic.description, `Articles about ${topic.name} from ${name}.`], name), cardImage(`/topics/${encodeURIComponent(slug)}`, topic.name));
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  return <TopicPage slug={(await params).slug} />;
}
