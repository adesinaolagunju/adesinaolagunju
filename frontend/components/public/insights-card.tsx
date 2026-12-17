import Image from "next/image";
import Link from "next/link";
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

/** One editorial row: Playfair title, excerpt, and a meta line ("12 March 2026, 8 min read"). Shared by the list and topic and tag pages. */
export function InsightsCard({ article }: { article: InsightsArticle }) {
  const cover = safeMediaUrl(article.cover?.url);
  return <article className="insight-row">
    {cover && article.cover && <Image className="insight-thumb" src={cover} alt={article.cover.alt}
      width={Math.min(article.cover.width, 640)} height={Math.min(article.cover.height, 427)} sizes="(min-width: 768px) 240px, 100vw"
      style={{ maxWidth: `${article.cover.width}px` }} />}
    <div className="insight-row-text">
      <h2 className="editorial-title"><Link href={`/insights/${encodeURIComponent(article.slug)}`}>{article.title}</Link></h2>
      {article.subtitle && <p className="ds-muted">{article.subtitle}</p>}
      <p className="insight-excerpt">{article.excerpt || "No summary provided."}</p>
      <p className="ds-muted text-sm">
        <time dateTime={article.published_at}>{longDateLabel(article.published_at)}</time>, {article.reading_time} min read
        {article.topic && <>{" · "}<Link className="ds-link" href={`/topics/${encodeURIComponent(article.topic.slug)}`}>{article.topic.name}</Link></>}
      </p>
    </div>
  </article>;
}
