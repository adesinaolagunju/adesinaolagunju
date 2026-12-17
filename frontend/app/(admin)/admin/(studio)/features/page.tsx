import type { Metadata } from "next";
import { FeaturesPage } from "@/components/admin/site/features-page";

export const metadata: Metadata = { title: "Features · Studio" };

export default function Route() {
  return <FeaturesPage />;
}
