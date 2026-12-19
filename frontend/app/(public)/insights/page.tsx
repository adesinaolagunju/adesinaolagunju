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
  return <main id="main-content" tabIndex={-1} className="flex-1">
    {collection && <JsonLd value={collection} />}
    <header className="r7-hero">
      <div className="ui-container r7-hero-inner">
        <p className="ui-eyebrow">{copy("insights.eyebrow")}</p>
        <h1 className="r7-title">{copy("insights.title")}</h1>
        <p className="r7-meta">{results.length} public article{results.length === 1 ? "" : "s"}. Drafts and private notes are never listed here.</p>
      </div>
    </header>
    <div className="ui-container r7-sheet">
    <InsightsBrowser articles={results} topics={topics} tags={tags} />
    </div>
  </main>;
}
