import { ImageResponse } from "next/og";
import { OgCard, siteHost } from "@/lib/og-card";
import { getPublicPortfolio, getPublicProjectMetadata } from "@/lib/public-portfolio";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { publicName } from "@/lib/seo";
import { staticParams } from "@/lib/static-params";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Case study preview";

export async function generateStaticParams() {
  const result = await readPublicOrUnavailable(getPublicPortfolio());
  if (!result.ok) return staticParams([]);
  return staticParams(result.data.projects.map((project) => project.slug));
}

/** The case study's card when it has no cover: its title and summary, on the owner's site name. */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const name = await publicName();
  const result = await getPublicProjectMetadata(slug);
  const project = result.ok ? result.data : null;
  return new ImageResponse(
    <OgCard kicker="Case study" title={project?.title ?? name} detail={project?.summary || undefined} site={name} host={siteHost()} />,
    { ...size },
  );
}
