"use client";

import Link from "next/link";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { InsightsCard, type InsightsArticle } from "@/components/public/insights-card";
import type { components } from "@/lib/schema.generated";

type Topic = components["schemas"]["PublicCategory"];
type Tag = components["schemas"]["PublicTag"];

/**
 * The Insights list. The full list is in the server HTML; topic, tag and search filters run in the
 * browser over that same data, so nothing is read from the server per request.
 */
export function InsightsBrowser({ articles, topics, tags }: {
  articles: InsightsArticle[]; topics: Topic[]; tags: Tag[];
}) {
  const [topic, setTopic] = useState("");
  const [tag, setTag] = useState("");
  const [search, setSearch] = useState("");

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return articles.filter((article) => {
      if (topic && article.topic?.slug !== topic) return false;
      if (tag && !article.tags.some((item) => item.slug === tag)) return false;
      if (needle) {
        const haystack = `${article.title} ${article.subtitle} ${article.excerpt}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [articles, topic, tag, search]);

  const filtered = Boolean(topic || tag || search.trim());
  // The newest featured article (or simply the newest) leads the unfiltered list as a large card.
  const lead = !filtered && visible.length > 1 ? (visible.find((article) => article.featured) ?? visible[0]) : null;
  const rest = lead ? visible.filter((article) => article !== lead) : visible;

  return <>
    <section aria-label="Filter articles" className="insights-filters">
      <label className="work-select insights-search"><span>Search articles</span>
        <span className="insights-search-field"><Search aria-hidden="true" size={18} />
          <input className="ds-input" type="search" value={search} placeholder="Title or excerpt" maxLength={150} onChange={(event) => setSearch(event.target.value)} /></span>
      </label>
      {topics.length > 0 && <ul className="work-chips" aria-label="Topic">
        <li><button type="button" className="work-chip" aria-pressed={!topic} onClick={() => setTopic("")}>All</button></li>
        {topics.map((item) => <li key={item.slug}><button type="button" className="work-chip" aria-pressed={topic === item.slug} onClick={() => setTopic(item.slug)}>{item.name}</button></li>)}
      </ul>}
      {tags.length > 0 && <details className="insights-more" open={Boolean(tag) || undefined}>
        <summary>More filters{tag ? " (1)" : ""}</summary>
        <ul className="work-chips is-wrapping" aria-label="Tag">
          <li><button type="button" className="work-chip" aria-pressed={!tag} onClick={() => setTag("")}>All tags</button></li>
          {tags.map((item) => <li key={item.slug}><button type="button" className="work-chip" aria-pressed={tag === item.slug} onClick={() => setTag(item.slug)}>{item.name}</button></li>)}
        </ul>
      </details>}
      <p className="r7-meta" aria-live="polite">{visible.length} of {articles.length} published articles.</p>
    </section>
    {visible.length === 0 ? <p className="ds-muted mt-10">No public articles match these filters.</p> : <>
      {lead && <div className="insights-lead"><InsightsCard article={lead} featured /></div>}
      {rest.length > 0 && <ol className="insight-grid">{rest.map((article) => <li key={article.slug}><InsightsCard article={article} /></li>)}</ol>}
    </>}
    {topics.length > 0 && <nav aria-label="Topic pages" className="insights-topics">
      <span className="r7-meta">Browse by topic:</span>
      {topics.map((item) => <Link key={item.slug} className="ds-link" href={`/topics/${encodeURIComponent(item.slug)}`}>{item.name}</Link>)}
    </nav>}
  </>;
}
