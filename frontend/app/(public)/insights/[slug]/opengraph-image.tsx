import { ImageResponse } from "next/og";
import { OgCard, siteHost } from "@/lib/og-card";
import { getArticleIndex, getReadingArticleMetadata } from "@/lib/public-articles";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { publicName } from "@/lib/seo";
import { staticParams } from "@/lib/static-params";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Article preview";

export async function generateStaticParams() {
  const result = await readPublicOrUnavailable(getArticleIndex());
  if (!result.ok) return staticParams([]);
  return staticParams(result.data.results.map((article) => article.slug));
}

/** The article's card when it has no cover: its title, topic and author, on the owner's site name. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const name = await publicName();
  const result = await getReadingArticleMetadata(slug);
  const article = result.ok ? result.data : null;
  return new ImageResponse(
    <OgCard kicker={article?.topic?.name ?? "Insights"} title={article?.title ?? name}
      detail={article ? `By ${article.author}` : undefined} site={name} host={siteHost()} />,
    { ...size },
  );
}
