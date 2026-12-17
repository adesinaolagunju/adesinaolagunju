import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { SitePageView, sitePageMetadataSource } from "@/components/public/site-page";

export const instant = false;

export async function generateMetadata(): Promise<Metadata> {
  const page = await sitePageMetadataSource("press");
  return page ? pageMetadata(page.title, "/press", page.meta_description || page.intro) : { title: "Press kit", robots: { index: false } };
}

export default function Page() {
  return <SitePageView kind="press" />;
}
