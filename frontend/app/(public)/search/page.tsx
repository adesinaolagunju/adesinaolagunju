import { canonical } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { searchPublic, type SearchResult } from "@/lib/public-search";
import { UpstreamUnavailableError } from "@/lib/public-fetch";

export const instant = false;

export const metadata: Metadata = {
  alternates: { canonical: canonical("/search") },
  title: "Search",
  description: "Search the published writing, case studies and photographs on this site. Results are not indexed.",
  robots: { index: false, follow: false },
};

const labels: Record<string, string> = {
  biography: "Biography", articles: "Articles", projects: "Projects", gallery: "Gallery",
  credentials: "Credentials", initiatives: "Initiatives",
};

async function Results({ params }: { params: Promise<{ q?: string | string[]; page?: string | string[] }> }) {
  const values = await params;
  const query = typeof values.q === "string" ? values.q.trim().slice(0, 150) : "";
  const rawPage = typeof values.page === "string" ? values.page : "1";
  const page = /^\d{1,3}$/.test(rawPage) ? Math.max(1, Math.min(100, Number(rawPage))) : 1;
  // Search is dynamic and noindex. Backend trouble shows the message below, not a cached copy.
  const result = query ? await searchPublic(query, page).catch((error: unknown) => {
    if (error instanceof UpstreamUnavailableError) return null;
    throw error;
  }) : null;
  const data = result?.ok ? result.data : null;
  const groups = new Map<string, SearchResult[]>();
  data?.results.forEach((item) => groups.set(item.group, [...(groups.get(item.group) ?? []), item]));
  const href = (number: number) => `/search?${new URLSearchParams({ q: query, page: String(number) })}`;
  return <>
    <form action="/search" className="search-page-form">
      <label htmlFor="search-page-query" className="ds-label">Search terms</label>
      <input id="search-page-query" type="search" name="q" className="ds-input" defaultValue={query} maxLength={150} />
      <button type="submit" className="ds-button ds-button-primary">Search</button>
    </form>
    {!query ? <p>Enter a search term to explore published content.</p> : !data
      ? <p role="alert">Search is temporarily unavailable. Please try again.</p>
      : <section aria-live="polite">
        <p>{data.count} {data.count === 1 ? "result" : "results"} for “{query}”.</p>
        {data.count === 0 && <p>No matching published content found.</p>}
        {data.count > 0 && data.results.length === 0 && <p>No results on this page.</p>}
        {[...groups].map(([group, items]) => <section key={group} className="search-group">
          <h2>{labels[group] ?? group}</h2><ul>{items.map((item) =>
            <li key={`${item.group}-${item.url}-${item.title}`}><h3><Link href={item.url}>{item.title}</Link></h3>
              <p>{item.snippet}</p></li>)}</ul>
        </section>)}
        <nav aria-label="Search results pages" className="search-pagination">
          {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
          {page < 100 && page * data.page_size < data.count && <Link href={href(page + 1)}>Next</Link>}
        </nav>
      </section>}
  </>;
}

export default function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> }) {
  return <main id="main-content" tabIndex={-1} className="ds-container search-page">
    <h1>Search</h1>
    <Suspense fallback={<p role="status">Loading search results…</p>}><Results params={searchParams} /></Suspense>
  </main>;
}
