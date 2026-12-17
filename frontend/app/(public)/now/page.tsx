import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { SitePageView, sitePageMetadataSource } from "@/components/public/site-page";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const page = await sitePageMetadataSource("now");
  return page ? pageMetadata(page.title, "/now", page.meta_description || page.intro) : { title: "Now", robots: { index: false } };
}

export default function Page() {
  return <SitePageView kind="now" />;
}
