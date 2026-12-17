import type { Metadata } from "next";
import { SiteChromePage } from "@/components/admin/site/site-chrome-page";

export const metadata: Metadata = { title: "Header & footer · Studio" };

export default function HeaderFooterRoute() {
  return <SiteChromePage />;
}
