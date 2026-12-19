import Image from "next/image";
import { Card, CardTitle } from "@/components/ui";
import { safeMediaUrl } from "@/lib/career";
import type { components } from "@/lib/schema.generated";

export type InsightsArticle = components["schemas"]["PublicArticleSummary"];

/** Date shown on cards. The raw ISO value is in the `dateTime` attribute of the <time> element. */
export function publishedLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date withheld";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

/** The date as "12 March 2026" (UTC, so the server and the reader agree). */
export function longDateLabel(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date withheld";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

/** A branded cover when the article has none: the topic and title on the theme colours (decorative; the title is in the card). */
function GeneratedCover({ article }: { article: InsightsArticle }) {
  return <div className="insight-cover-generated" aria-hidden="true">
    {article.topic && <span className="insight-cover-topic">{article.topic.name}</span>}
    <span className="insight-cover-title">{article.title}</span>
  </div>;
}

/**
 * One article as a card (phase R7): cover (or a generated cover), topic, title (the card's link), subtitle, excerpt,
 * and "12 March 2026 · 8 min read". `featured` is the large horizontal version at the top of the list.
 * Shared by the Insights list and the topic and tag pages.
 */
export function InsightsCard({ article, featured = false, heading = "h2" }: { article: InsightsArticle; featured?: boolean; heading?: "h2" | "h3" }) {
  const cover = safeMediaUrl(article.cover?.url);
  return <Card as="article" interactive padding="none" className="insight-card" data-featured={featured ? "" : undefined}>
    <div className="insight-card-media">
      {cover && article.cover
        ? <Image className="insight-cover" src={cover} alt={article.cover.alt} width={Math.min(article.cover.width, 1200)} height={Math.min(article.cover.height, 800)}
          sizes={featured ? "(min-width: 1024px) 50vw, 100vw" : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"} priority={featured} />
        : <GeneratedCover article={article} />}
    </div>
    <div className="ui-card-body">
      {(article.topic || featured) && <p className="ui-eyebrow">{featured ? <>Featured{article.topic ? " · " : ""}</> : null}{article.topic?.name}</p>}
      <CardTitle as={heading} href={`/insights/${encodeURIComponent(article.slug)}`} className="insight-card-title">{article.title}</CardTitle>
      {article.subtitle && <p className="insight-subtitle">{article.subtitle}</p>}
      {(featured || !article.subtitle) && article.excerpt && <p className="insight-excerpt">{article.excerpt}</p>}
      <p className="r7-meta insight-meta"><time dateTime={article.published_at}>{longDateLabel(article.published_at)}</time>
        <span aria-hidden="true"> · </span>{article.reading_time} min read</p>
    </div>
  </Card>;
}
