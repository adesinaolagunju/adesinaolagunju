import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { LinksPageView, linksPageMetadataSource } from "@/components/public/links-page";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const page = await linksPageMetadataSource();
  return page ? pageMetadata("Links", "/links", page.headline || `Links from ${page.name}.`) : { title: "Links", robots: { index: false } };
}

export default function Page() {
  return <LinksPageView />;
}
