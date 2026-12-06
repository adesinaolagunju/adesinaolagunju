import { InsightsBrowser } from "@/components/public/insights-browser";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { getArticleIndex } from "@/lib/public-articles";
import { readPublicOrUnavailable } from "@/lib/public-fetch";
import { pageMetadata } from "@/lib/seo";

export const instant = false;

export function generateMetadata() { return pageMetadata("Insights", "/insights"); }

/** Every published article, newest first. Topic, tag and search filters run in the browser (no request parameters). */
export default async function Page() {
  const result = await readPublicOrUnavailable(getArticleIndex());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const { results, topics, tags } = result.data;
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-16 sm:py-24">
    <header className="portfolio-hero">
      <p className="ds-muted text-xs font-bold uppercase tracking-[.18em]">Insights</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">Essays and notes</h1>
      <p className="ds-muted mt-3 text-sm">{results.length} public article{results.length === 1 ? "" : "s"}. Drafts and private notes are never listed here.</p>
    </header>
    <InsightsBrowser articles={results} topics={topics} tags={tags} />
  </main>;
}
