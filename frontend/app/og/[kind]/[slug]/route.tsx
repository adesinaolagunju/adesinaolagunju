import { ImageResponse } from "next/og";
import { OgCard, siteHost } from "@/lib/og-card";
import { brandColours } from "@/lib/brand-colours";
import { getArticleIndex, getArticleIndexMetadata, getReadingArticleMetadata } from "@/lib/public-articles";
import { getPublicPortfolio, getPublicProjectMetadata } from "@/lib/public-portfolio";
import { getGalleryAlbumMetadata, getGalleryAlbums } from "@/lib/public-gallery";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { publicName } from "@/lib/seo";

/**
 * The generated social card for an item with no cover: /og/insights/<slug>, /og/work/<slug>, /og/albums/<slug>,
 * /og/topics/<slug>. One stable route (not the per-segment opengraph-image files), because those are served under
 * a content hash in production and the pages must name a URL that stays the same.
 */
const KINDS = ["insights", "work", "albums", "topics"] as const;
type Kind = (typeof KINDS)[number];

export async function generateStaticParams() {
  const params: { kind: Kind; slug: string }[] = [];
  const articles = await readPublicOrUnavailable(getArticleIndex());
  if (articles.ok) {
    params.push(...articles.data.results.map((item) => ({ kind: "insights" as const, slug: item.slug })));
    params.push(...articles.data.topics.map((item) => ({ kind: "topics" as const, slug: item.slug })));
  }
  const portfolio = await readPublicOrUnavailable(getPublicPortfolio());
  if (portfolio.ok) params.push(...portfolio.data.projects.map((item) => ({ kind: "work" as const, slug: item.slug })));
  const albums = await readPublicOrUnavailable(getGalleryAlbums());
  if (albums.ok) params.push(...albums.data.map((item) => ({ kind: "albums" as const, slug: item.slug })));
  const valid = params.filter((item) => /^[a-zA-Z0-9_-]{1,120}$/.test(item.slug));
  // With Cache Components an empty list is a build error: one placeholder (it fails the slug check, so it 404s).
  return valid.length ? valid : [{ kind: "insights" as const, slug: ".placeholder" }];
}

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; slug: string }> }) {
  const { kind, slug } = await params;
  if (!(KINDS as readonly string[]).includes(kind) || !/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) {
    return new Response("Not found", { status: 404 });
  }
  const [name, colours] = await Promise.all([publicName(), brandColours()]);
  const host = siteHost();
  const size = { width: 1200, height: 630 };
  let card;
  if (kind === "insights") {
    const result = await getReadingArticleMetadata(slug);
    const article = result.ok ? result.data : null;
    card = <OgCard kicker={article?.topic?.name ?? "Insights"} title={article?.title ?? name}
      detail={article ? `By ${article.author}` : undefined} site={name} host={host} colours={colours} />;
  } else if (kind === "work") {
    const result = await getPublicProjectMetadata(slug);
    const project = result.ok ? result.data : null;
    card = <OgCard kicker="Case study" title={project?.title ?? name} detail={project?.summary || undefined} site={name} host={host} colours={colours} />;
  } else if (kind === "albums") {
    const result = await getGalleryAlbumMetadata(slug);
    const album = result.ok ? result.data.album : null;
    card = <OgCard kicker="Album" title={album?.name ?? name} detail={album?.description || undefined} site={name} host={host} colours={colours} />;
  } else {
    const result = await getArticleIndexMetadata();
    const topic = result.ok ? result.data.topics.find((item) => item.slug === slug) ?? null : null;
    card = <OgCard kicker="Topic" title={topic?.name ?? name} detail={topic?.description || undefined} site={name} host={host} colours={colours} />;
  }
  return new ImageResponse(card, { ...size });
}
