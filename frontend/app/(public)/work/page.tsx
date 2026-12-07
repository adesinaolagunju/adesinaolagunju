import { PortfolioPage } from "@/components/public/portfolio-pages";
import { getPublicPortfolio } from "@/lib/public-portfolio";
import { optionalPublic, readPublicOrUnavailable } from "@/lib/public-fetch";
import { pageMetadata, publicName, routeDescription } from "@/lib/seo";

export const instant = false;

export async function generateMetadata() {
  const name = await publicName();
  const portfolio = optionalPublic(await readPublicOrUnavailable(getPublicPortfolio()));
  const count = portfolio?.projects.length ?? 0;
  const technologies = (portfolio?.technologies ?? []).map((item) => item.name).slice(0, 5);
  const parts = [`Case studies from ${name}:`, count ? `${count} ${count === 1 ? "project" : "projects"}` + (technologies.length ? ` built with ${technologies.join(", ")}.` : ".") : "the work, the problem it solved and the outcome."];
  return pageMetadata("Work", "/work", routeDescription(parts, name));
}

export default function PortfolioRoute() {
  return <PortfolioPage />;
}
