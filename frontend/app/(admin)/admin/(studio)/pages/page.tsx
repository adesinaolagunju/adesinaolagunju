import type { Metadata } from "next";
import { SitePagesPage } from "@/components/admin/site/site-pages-page";

export const metadata: Metadata = { title: "Pages · Studio" };

export default function PagesRoute() {
  return <SitePagesPage />;
}
