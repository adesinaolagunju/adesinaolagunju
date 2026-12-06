import { pageMetadata } from "@/lib/seo";
import { PortfolioPage } from "@/components/public/portfolio-pages";

export const instant = false;

export function generateMetadata() { return pageMetadata("Work", "/work"); }

export default function PortfolioRoute() {
  return <PortfolioPage />;
}
