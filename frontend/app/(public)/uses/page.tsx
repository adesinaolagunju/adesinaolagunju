import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { SitePageView, sitePageMetadataSource } from "@/components/public/site-page";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const page = await sitePageMetadataSource("uses");
  return page ? pageMetadata(page.title, "/uses", page.meta_description || page.intro) : { title: "Uses", robots: { index: false } };
}

export default function Page() {
  return <SitePageView kind="uses" />;
}
