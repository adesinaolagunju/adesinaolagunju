import type { Metadata } from "next";
import { SiteTextPage } from "@/components/admin/site/site-text-page";

export const metadata: Metadata = { title: "Site text · Studio" };

export default function SiteTextRoute() {
  return <SiteTextPage />;
}
