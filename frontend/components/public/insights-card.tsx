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

/** One article card. Shared by the Insights list, topic pages and tag pages. */
export function InsightsCard({ article }: { article: InsightsArticle }) {
  const cover = safeMediaUrl(article.cover?.url);
  return <article className={`writing-card ds-card ${article.featured ? "is-featured" : ""}`}>
    {cover && article.cover ? <Image className="writing-cover" src={cover} alt={article.cover.alt}
      width={Math.min(article.cover.width, 1200)} height={Math.min(article.cover.height, 800)} sizes="(min-width: 1024px) 30vw, 90vw" /> :
      <div className="writing-cover-empty" aria-label="Cover withheld">Cover withheld</div>}
    <div className="writing-card-body">
      {article.featured && <p className="ds-muted text-xs font-bold uppercase tracking-[.14em]">Featured</p>}
      <h2 className="text-xl font-semibold"><Link className="ds-link" href={`/insights/${encodeURIComponent(article.slug)}`}>{article.title}</Link></h2>
      {article.subtitle && <p className="ds-muted mt-1 text-sm">{article.subtitle}</p>}
      <p className="ds-muted mt-3 text-sm">{article.excerpt || "No summary provided."}</p>
      <p className="ds-muted mt-4 text-xs">
        {article.topic ? <Link className="ds-link" href={`/topics/${encodeURIComponent(article.topic.slug)}`}>{article.topic.name}</Link> : "Uncategorised"}
        {" · "}<time dateTime={article.published_at}>{publishedLabel(article.published_at)}</time> · {article.reading_time} min read
      </p>
      {!!article.tags.length && <p className="ds-muted mt-1 text-xs">Tags: {article.tags.map((tag) => tag.name).join(", ")}</p>}
    </div>
  </article>;
}

