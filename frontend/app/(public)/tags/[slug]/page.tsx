import { breadcrumbNode } from "@/lib/structured-data";
import { JsonLd } from "@/components/public/json-ld";
import { publicName, routeDescription } from "@/lib/seo";
import { TagPage } from "@/components/public/topic-pages";
import { getArticleIndex, getArticleIndexMetadata } from "@/lib/public-articles";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { canonical, pageMetadata, structuredOrigin } from "@/lib/seo";
import { staticParams } from "@/lib/static-params";

export const instant = false;

export async function generateStaticParams() {
  // Never throws: a failed read prebuilds nothing and the pages render on request.
  const result = await readPublicOrUnavailable(getArticleIndex());
  if (!result.ok) return staticParams([]);
  return staticParams(result.data.tags.map((tag) => tag.slug));
}

/** Tag pages are thin: kept out of search results but still followed. */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const result = await getArticleIndexMetadata();
  if (!result.ok) return "unavailable" in result ? { title: "Tag" } : { title: "Tag not found", robots: { index: false } };
  const tag = result.data.tags.find((item) => item.slug === slug);
  if (!tag) return { title: "Tag not found", robots: { index: false } };
  const name = await publicName();
  return { ...pageMetadata(tag.name, `/tags/${encodeURIComponent(slug)}`, routeDescription([`Articles tagged ${tag.name} from`, name + "."], name)), robots: { index: false, follow: true } };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const origin = structuredOrigin();
  const index = optionalPublic(await readPublicOrUnavailable(getArticleIndex()));
  const tag = index?.tags.find((item) => item.slug === slug) ?? null;
  const trail = origin && tag ? breadcrumbNode([{ name: "Home", url: canonical("/") }, { name: "Insights", url: canonical("/insights") },
    { name: tag.name, url: canonical(`/tags/${encodeURIComponent(slug)}`) }]) : null;
  return <>{trail && <JsonLd value={trail} />}<TagPage slug={slug} /></>;
}
