import { collectionPageNode } from "@/lib/structured-data";
import { getSiteCopy } from "@/lib/public-site";
import { JsonLd } from "@/components/public/json-ld";
import { InsightsBrowser } from "@/components/public/insights-browser";
import { PublicNotFound, PublicUnavailable } from "@/components/public/public-states";
import { getArticleIndex } from "@/lib/public-articles";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { canonical, ownerDisplayName, pageMetadata, publicName, routeDescription, structuredOrigin } from "@/lib/seo";

export const instant = false;

export async function generateMetadata() {
  const name = await publicName();
  const index = optionalPublic(await readPublicOrUnavailable(getArticleIndex())) ?? null;
  const topics = (index?.topics ?? []).map((topic) => topic.name).slice(0, 6);
  return pageMetadata("Insights", "/insights", routeDescription(["Essays and notes from", name + ".", topics.length ? "Topics: " + topics.join(", ") + "." : ""], name));
}

/** Every published article, newest first. Topic, tag and search filters run in the browser (no request parameters). */
export default async function Page() {
  const result = await readPublicOrUnavailable(getArticleIndex());
  if (!result.ok) return "unavailable" in result ? <PublicUnavailable /> : <PublicNotFound parentHref="/" parentLabel="Home" />;
  const { results, topics, tags } = result.data;
  const copy = await getSiteCopy();
  const origin = structuredOrigin();
  const owner = await ownerDisplayName();
  const collection = origin && owner ? collectionPageNode({
    origin, path: "/insights", name: "Insights",
    description: routeDescription(["Essays and notes from", owner + ".", topics.length ? "Topics: " + topics.slice(0, 6).map((topic) => topic.name).join(", ") + "." : ""], owner),
    items: results.map((item) => ({ url: canonical(`/insights/${encodeURIComponent(item.slug)}`), name: item.title })),
  }) : null;
  return <main id="main-content" tabIndex={-1} className="ds-container flex-1 py-16 sm:py-24">
    {collection && <JsonLd value={collection} />}
    <header className="portfolio-hero">
      <p className="ds-muted text-xs font-bold uppercase tracking-[.18em]">{copy("insights.eyebrow")}</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{copy("insights.title")}</h1>
      <p className="ds-muted mt-3 text-sm">{results.length} public article{results.length === 1 ? "" : "s"}. Drafts and private notes are never listed here.</p>
    </header>
    <InsightsBrowser articles={results} topics={topics} tags={tags} />
  </main>;
}
