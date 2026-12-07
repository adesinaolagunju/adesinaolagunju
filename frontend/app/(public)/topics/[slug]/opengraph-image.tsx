import { ImageResponse } from "next/og";
import { OgCard, siteHost } from "@/lib/og-card";
import { getArticleIndex, getArticleIndexMetadata } from "@/lib/public-articles";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { publicName } from "@/lib/seo";
import { staticParams } from "@/lib/static-params";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Topic preview";

export async function generateStaticParams() {
  const result = await readPublicOrUnavailable(getArticleIndex());
  if (!result.ok) return staticParams([]);
  return staticParams(result.data.topics.map((topic) => topic.slug));
}

/** The topic's card: its name and description, on the owner's site name. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const name = await publicName();
  const result = await getArticleIndexMetadata();
  const topic = result.ok ? result.data.topics.find((item) => item.slug === slug) ?? null : null;
  return new ImageResponse(
    <OgCard kicker="Topic" title={topic?.name ?? name} detail={topic?.description || undefined} site={name} host={siteHost()} />,
    { ...size },
  );
}
