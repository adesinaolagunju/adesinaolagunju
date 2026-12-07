import { PortfolioPage } from "@/components/public/portfolio-pages";
import { getPublicPortfolio } from "@/lib/public-portfolio";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { canonical, ownerDisplayName, pageMetadata, publicName, routeDescription, structuredOrigin } from "@/lib/seo";
import { collectionPageNode } from "@/lib/structured-data";
import { JsonLd } from "@/components/public/json-ld";

export const instant = false;

export async function generateMetadata() {
  const name = await publicName();
  const portfolio = optionalPublic(await readPublicOrUnavailable(getPublicPortfolio()));
  const count = portfolio?.projects.length ?? 0;
  const technologies = (portfolio?.technologies ?? []).map((item) => item.name).slice(0, 5);
  const parts = [`Case studies from ${name}:`, count ? `${count} ${count === 1 ? "project" : "projects"}` + (technologies.length ? ` built with ${technologies.join(", ")}.` : ".") : "the work, the problem it solved and the outcome."];
  return pageMetadata("Work", "/work", routeDescription(parts, name));
}

export default async function PortfolioRoute() {
  const origin = structuredOrigin();
  const owner = await ownerDisplayName();
  const portfolio = optionalPublic(await readPublicOrUnavailable(getPublicPortfolio()));
  const collection = origin && owner && portfolio ? collectionPageNode({
    origin, path: "/work", name: "Work",
    description: routeDescription(["Case studies from", owner + ":", portfolio.projects.slice(0, 5).map((item) => item.title).join(", ") + "."], owner),
    items: portfolio.projects.map((item) => ({ url: canonical(`/work/${encodeURIComponent(item.slug)}`), name: item.title })),
  }) : null;
  return <>{collection && <JsonLd value={collection} />}<PortfolioPage /></>;
}
