import type { Metadata } from "next";
import { NewsletterOverview } from "@/components/admin/newsletter-overview";

export const metadata: Metadata = { title: "Newsletter overview" };

export default function Page() {
  return <NewsletterOverview />;
}
