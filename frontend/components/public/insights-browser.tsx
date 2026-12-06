"use client";

import Link from "next/link";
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

  return <>
    <section aria-label="Filter articles" className="portfolio-filters mt-12">
      <label className="ds-label">Search<input className="ds-input" type="search" value={search} placeholder="Title or excerpt"
        maxLength={150} onChange={(event) => setSearch(event.target.value)} /></label>
      <div className="portfolio-filter-row"><span className="portfolio-filter-label">Topic</span>
        <button type="button" className={`portfolio-chip ${!topic ? "is-active" : ""}`} aria-pressed={!topic} onClick={() => setTopic("")}>All</button>
        {topics.map((item) => <button key={item.slug} type="button" className={`portfolio-chip ${topic === item.slug ? "is-active" : ""}`}
          aria-pressed={topic === item.slug} onClick={() => setTopic(item.slug)}>{item.name}</button>)}
      </div>
      <div className="portfolio-filter-row"><span className="portfolio-filter-label">Tag</span>
        <button type="button" className={`portfolio-chip ${!tag ? "is-active" : ""}`} aria-pressed={!tag} onClick={() => setTag("")}>All</button>
        {tags.map((item) => <button key={item.slug} type="button" className={`portfolio-chip ${tag === item.slug ? "is-active" : ""}`}
          aria-pressed={tag === item.slug} onClick={() => setTag(item.slug)}>{item.name}</button>)}
      </div>
      <nav aria-label="Topic pages" className="ds-muted mt-4 flex flex-wrap gap-4 text-sm">
        {topics.map((item) => <Link key={item.slug} className="ds-link" href={`/topics/${encodeURIComponent(item.slug)}`}>{item.name}</Link>)}
      </nav>
    </section>
    <p className="ds-muted mt-6 text-sm" aria-live="polite">{visible.length} of {articles.length} published articles.</p>
    {visible.length === 0 ? <p className="ds-muted mt-10">No public articles match these filters.</p> :
      <div className="writing-grid mt-6">{visible.map((article) => <InsightsCard key={article.slug} article={article} />)}</div>}
  </>;
}
